from __future__ import annotations

import io
import json
import re
import uuid
import zipfile
import zlib
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any

from PIL import Image, UnidentifiedImageError
from pydantic import ValidationError

from .config import MAX_IMAGE_PIXELS
from .models import (
    ImportMode,
    InventoryItem,
    MenuPreset,
    ProfileExportBundle,
    RecipeNoteUpdate,
)
from .security import is_safe_upload_filename
from .storage import MAX_SAFETY_BACKUPS, DataStore

MAX_IMPORT_BODY_BYTES = 50 * 1024 * 1024
MAX_ZIP_ENTRIES = 250
MAX_ZIP_PROFILE_BYTES = 5 * 1024 * 1024
MAX_ZIP_IMAGE_BYTES = 8 * 1024 * 1024
MAX_ZIP_TOTAL_UNCOMPRESSED = 64 * 1024 * 1024
_READ_CHUNK_BYTES = 64 * 1024

SAFE_IMAGE_URL_RE = re.compile(r"^\./api/uploads/[a-zA-Z0-9_-]+\.webp$")
SAFE_SAFETY_BACKUP_RE = re.compile(r"^pre-restore-\d{8}-\d{6}-[0-9a-f]{4}\.zip$")
SAFE_QUARANTINE_RE = re.compile(r"^[a-zA-Z0-9._-]+\.corrupt-\d{8}-\d{6}-[0-9a-f]{4}$")
_SYMLINK_MODE = 0o120000
_FILETYPE_MASK = 0o170000

Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS


class BackupValidationError(ValueError):
    """Validation failure raised before mutating data during backup import."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


def _safe_filename_from_url(url: str | None) -> str | None:
    if not url or not SAFE_IMAGE_URL_RE.match(url):
        return None
    fname = url.rsplit("/", 1)[-1]
    return fname if is_safe_upload_filename(fname) else None


def _dedup_valid_ids(recipe_ids: list[str], valid_ids: set[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for rid in recipe_ids:
        if rid in valid_ids and rid not in seen:
            seen.add(rid)
            out.append(rid)
    return out


def build_export_bundle(
    store: DataStore,
    *,
    exported_at: str,
    update_last_backup: bool = True,
) -> ProfileExportBundle:
    inventory = store.get_inventory()
    profile = store.get_profile()
    if update_last_backup:
        profile.last_backup_at = exported_at
        store.save_profile(profile)
    recipes = store.get_recipes()
    menu = store.get_menu()
    menu_presets = store.get_menu_presets()
    shopping = store.get_shopping()

    custom_recipes = [r for r in recipes if r.source in ("custom", "ai")]
    recipe_overrides = [r for r in recipes if r.source == "edited"]
    notes = {
        r.id: RecipeNoteUpdate(rating=r.rating, tasting_note=r.tasting_note)
        for r in recipes
        if r.rating is not None or r.tasting_note.strip()
    }
    made_counts = {r.id: r.made_count for r in recipes if r.made_count > 0}
    recipe_images = {
        r.id: r.image_url
        for r in recipes
        if r.image_url and SAFE_IMAGE_URL_RE.match(r.image_url)
    }

    return ProfileExportBundle(
        exported_at=exported_at,
        profile=profile,
        inventory=inventory,
        custom_recipes=custom_recipes,
        recipe_overrides=recipe_overrides,
        recipe_notes=notes,
        made_counts=made_counts,
        menu=menu,
        menu_presets=menu_presets,
        shopping=shopping,
        recipe_images=recipe_images,
    )


def build_backup_zip_bytes(
    store: DataStore,
    bundle: ProfileExportBundle,
    *,
    include_all_uploads: bool = False,
) -> bytes:
    buf = io.BytesIO()
    profile_bytes = json.dumps(bundle.model_dump(), ensure_ascii=False, indent=2).encode("utf-8")

    image_files: list[str] = []
    seen_files: set[str] = set()
    uploads_root = store.uploads_dir.resolve() if store.uploads_dir.is_dir() else None

    if uploads_root is not None:
        if include_all_uploads:
            for entry in sorted(store.uploads_dir.iterdir(), key=lambda p: p.name):
                if (
                    entry.is_file()
                    and is_safe_upload_filename(entry.name)
                    and entry.resolve().parent == uploads_root
                ):
                    image_files.append(entry.name)
                    seen_files.add(entry.name)
        else:
            candidate_urls: list[str | None] = list(bundle.recipe_images.values())
            for rec in bundle.custom_recipes:
                candidate_urls.append(rec.image_url)
            for rec in bundle.recipe_overrides:
                candidate_urls.append(rec.image_url)
            for url in candidate_urls:
                fname = _safe_filename_from_url(url)
                if not fname or fname in seen_files:
                    continue
                target = store.uploads_dir / fname
                if target.is_file() and target.resolve().parent == uploads_root:
                    image_files.append(fname)
                    seen_files.add(fname)

    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("profile.json", profile_bytes, compress_type=zipfile.ZIP_DEFLATED)
        for fname in image_files:
            data = (store.uploads_dir / fname).read_bytes()
            zf.writestr(f"uploads/{fname}", data, compress_type=zipfile.ZIP_STORED)

    return buf.getvalue()


def create_safety_backup(store: DataStore) -> str:
    store.backups_dir.mkdir(parents=True, exist_ok=True)
    exported_at = datetime.now(timezone.utc).isoformat()
    bundle = build_export_bundle(store, exported_at=exported_at, update_last_backup=False)
    zip_bytes = build_backup_zip_bytes(store, bundle, include_all_uploads=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    dest = store.backups_dir / f"pre-restore-{stamp}-{uuid.uuid4().hex[:4]}.zip"
    DataStore._write_bytes_atomic(dest, zip_bytes)
    store._prune_old_files(store.backups_dir, "pre-restore-*.zip", MAX_SAFETY_BACKUPS)
    return dest.name


def validate_webp_bytes(raw: bytes) -> None:
    if not raw or len(raw) > MAX_ZIP_IMAGE_BYTES:
        raise BackupValidationError("Yedek içindeki görsel izin verilen boyut sınırını aşıyor.", 400)
    Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
    try:
        with Image.open(io.BytesIO(raw)) as img:
            if img.format != "WEBP":
                raise BackupValidationError("Yedek içindeki görsel geçerli bir WebP dosyası değil.", 400)
            if img.size[0] * img.size[1] > MAX_IMAGE_PIXELS:
                raise BackupValidationError("Yedek içindeki görsel piksel sınırı (25 MP) aşıyor.", 400)
            img.verify()
    except BackupValidationError:
        raise
    except (Image.DecompressionBombError, UnidentifiedImageError, OSError, ValueError) as err:
        raise BackupValidationError("Yedek içindeki görsel bozuk veya geçersiz.", 400) from err


def _read_zip_member_bounded(zf: zipfile.ZipFile, info: zipfile.ZipInfo, max_bytes: int) -> bytes:
    chunks: list[bytes] = []
    total = 0
    with zf.open(info, mode="r") as handle:
        while True:
            chunk = handle.read(_READ_CHUNK_BYTES)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                raise BackupValidationError(
                    f"Arşiv dosyası izin verilen sınırı aşıyor: {info.filename}",
                    400,
                )
            chunks.append(chunk)
    return b"".join(chunks)


def _validate_zip_entry_name(name: str) -> None:
    if not name or "\x00" in name or "\\" in name or name.startswith("/"):
        raise BackupValidationError(f"Arşivde geçersiz dosya yolu: {name}", 400)
    if ".." in name.split("/") or ".." in PurePosixPath(name).parts:
        raise BackupValidationError(f"Arşivde güvensiz dosya yolu: {name}", 400)


def parse_import_json(raw_bytes: bytes) -> ProfileExportBundle:
    if len(raw_bytes) > MAX_ZIP_PROFILE_BYTES:
        raise BackupValidationError("JSON yedek dosyası en fazla 5 MB olabilir.", 413)
    try:
        parsed = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as err:
        raise BackupValidationError("Geçersiz JSON yedek dosyası.", 400) from err
    try:
        return ProfileExportBundle.model_validate(parsed)
    except ValidationError as err:
        raise BackupValidationError(f"Yedek şeması doğrulanamadı: {err.errors()[0].get('msg', 'geçersiz')}", 422) from err


def parse_import_zip(raw_bytes: bytes) -> tuple[ProfileExportBundle, dict[str, bytes]]:
    profile_bytes: bytes | None = None
    images: dict[str, bytes] = {}
    total_uncompressed = 0

    try:
        with zipfile.ZipFile(io.BytesIO(raw_bytes), mode="r") as zf:
            infos = zf.infolist()
            if len(infos) > MAX_ZIP_ENTRIES:
                raise BackupValidationError(
                    f"ZIP arşivi en fazla {MAX_ZIP_ENTRIES} girdi içerebilir.",
                    400,
                )
            for info in infos:
                name = info.filename
                _validate_zip_entry_name(name)
                if info.flag_bits & 0x1:
                    raise BackupValidationError("Şifreli ZIP arşivleri desteklenmiyor.", 400)
                if ((info.external_attr >> 16) & _FILETYPE_MASK) == _SYMLINK_MODE:
                    raise BackupValidationError("ZIP arşivinde sembolik bağlantıya izin verilmiyor.", 400)

                if info.is_dir():
                    if name != "uploads/":
                        raise BackupValidationError(f"ZIP arşivinde beklenmeyen klasör: {name}", 400)
                    continue

                if name == "profile.json":
                    if profile_bytes is not None:
                        raise BackupValidationError("ZIP arşivinde birden fazla profile.json bulundu.", 400)
                    data = _read_zip_member_bounded(zf, info, MAX_ZIP_PROFILE_BYTES)
                    total_uncompressed += len(data)
                    if total_uncompressed > MAX_ZIP_TOTAL_UNCOMPRESSED:
                        raise BackupValidationError("ZIP arşivi açıldığında izin verilen boyut sınırını aşıyor.", 400)
                    profile_bytes = data
                    continue

                if name.startswith("uploads/"):
                    fname = name[len("uploads/"):]
                    if "/" in fname or not is_safe_upload_filename(fname):
                        raise BackupValidationError(f"ZIP arşivinde geçersiz görsel adı: {name}", 400)
                    if fname in images:
                        raise BackupValidationError(f"ZIP arşivinde yinelenen görsel: {fname}", 400)
                    data = _read_zip_member_bounded(zf, info, MAX_ZIP_IMAGE_BYTES)
                    total_uncompressed += len(data)
                    if total_uncompressed > MAX_ZIP_TOTAL_UNCOMPRESSED:
                        raise BackupValidationError("ZIP arşivi açıldığında izin verilen boyut sınırını aşıyor.", 400)
                    validate_webp_bytes(data)
                    images[fname] = data
                    continue

                raise BackupValidationError(f"ZIP arşivinde beklenmeyen dosya: {name}", 400)
    except BackupValidationError:
        raise
    except (zipfile.BadZipFile, OSError, RuntimeError, zlib.error) as err:
        raise BackupValidationError("Geçersiz veya bozuk ZIP yedek dosyası.", 400) from err

    if profile_bytes is None:
        raise BackupValidationError("ZIP yedeğinde profile.json bulunamadı.", 400)

    bundle = parse_import_json(profile_bytes)
    return bundle, images


def _list_available_uploads(uploads_dir: Path) -> set[str]:
    if not uploads_dir.is_dir():
        return set()
    return {
        p.name
        for p in uploads_dir.iterdir()
        if p.is_file() and is_safe_upload_filename(p.name)
    }


def apply_profile_import(
    store: DataStore,
    payload: ProfileExportBundle,
    *,
    mode: ImportMode,
    built_in_preset_ids: frozenset[str],
    max_custom_presets: int,
    zip_images: dict[str, bytes] | None = None,
) -> dict[str, Any]:
    backup_file: str | None = None
    if mode == "replace":
        backup_file = create_safety_backup(store)

    store.uploads_dir.mkdir(parents=True, exist_ok=True)
    if zip_images is not None:
        for fname, img_bytes in zip_images.items():
            DataStore._write_bytes_atomic(store.uploads_dir / fname, img_bytes)
        if mode == "replace":
            for entry in list(store.uploads_dir.iterdir()):
                if entry.is_file() and is_safe_upload_filename(entry.name) and entry.name not in zip_images:
                    entry.unlink(missing_ok=True)

    available_uploads = _list_available_uploads(store.uploads_dir)

    store.save_profile(payload.profile)
    inv_by_id: dict[str, InventoryItem] = {}
    for item in payload.inventory:
        inv_by_id[item.id] = item
    migrated_inv = store.migrate_inventory_items(list(inv_by_id.values()))
    store.save_inventory(migrated_inv)

    seed_ids = store.get_seed_recipe_ids()
    deleted_seed_recs = set(payload.profile.deleted_seed_recipe_ids)
    base_recipes = store.get_seed_recipes() if mode == "replace" else store.get_recipes()
    by_id = {
        r.id: r
        for r in base_recipes
        if not (r.source == "seed" and r.id in deleted_seed_recs)
    }

    for custom in list(payload.custom_recipes) + list(payload.recipe_overrides):
        updates: dict[str, Any] = {}
        fname = _safe_filename_from_url(custom.image_url)
        if custom.image_url and (not fname or fname not in available_uploads):
            updates["image_url"] = None
        if custom.source == "seed":
            updates["source"] = "edited" if custom.id in seed_ids else "custom"
        elif custom.source not in ("custom", "ai", "edited"):
            updates["source"] = "custom"
        if updates:
            custom = custom.model_copy(update=updates)
        by_id[custom.id] = custom

    for rid, note_obj in payload.recipe_notes.items():
        if rid in by_id:
            by_id[rid].rating = note_obj.rating
            by_id[rid].tasting_note = note_obj.tasting_note
    for rid, cnt in payload.made_counts.items():
        if rid in by_id:
            by_id[rid].made_count = max(0, int(cnt))
    for rid, img_url in payload.recipe_images.items():
        if rid in by_id:
            fname = _safe_filename_from_url(img_url)
            by_id[rid].image_url = img_url if (fname and fname in available_uploads) else None

    if mode == "replace" or zip_images is not None:
        for rec in by_id.values():
            if rec.image_url:
                fname = _safe_filename_from_url(rec.image_url)
                if not fname or fname not in available_uploads:
                    rec.image_url = None

    store.save_recipes(list(by_id.values()))

    valid_id_set = set(by_id.keys())
    if payload.menu is not None:
        valid_ids = [rid for rid in payload.menu.recipe_ids if rid in valid_id_set]
        menu = payload.menu.model_copy(update={"recipe_ids": valid_ids})
        store.save_menu(menu)
    elif mode == "replace":
        seed_menu = store.get_seed_menu()
        valid_ids = [rid for rid in seed_menu.recipe_ids if rid in valid_id_set]
        store.save_menu(seed_menu.model_copy(update={"recipe_ids": valid_ids}))

    if mode == "replace" or payload.menu_presets:
        imported_presets: list[MenuPreset] = []
        seen_pids: set[str] = set()
        for preset in payload.menu_presets:
            if preset.built_in or preset.id in built_in_preset_ids or preset.id in seen_pids:
                continue
            dedup_ids = _dedup_valid_ids(preset.recipe_ids, valid_id_set)
            if not dedup_ids:
                continue
            seen_pids.add(preset.id)
            imported_presets.append(
                preset.model_copy(update={"built_in": False, "recipe_ids": dedup_ids})
            )
            if len(imported_presets) >= max_custom_presets:
                break
        store.save_menu_presets(imported_presets)

    if mode == "replace" or payload.shopping:
        store.save_shopping(list(payload.shopping))

    store.prune_expired_orders(payload.profile.order_retention_days)

    return {
        "imported": True,
        "mode": mode,
        "format": "zip" if zip_images is not None else "json",
        "inventory_count": len(migrated_inv),
        "custom_recipes_count": len(payload.custom_recipes),
        "recipe_overrides_count": len(payload.recipe_overrides),
        "avoid_rules_count": len(payload.profile.avoid_rules),
        "images_restored_count": len(zip_images) if zip_images is not None else 0,
        "backup_file": backup_file,
    }


def resolve_safety_backup_path(store: DataStore, filename: str) -> Path:
    if not SAFE_SAFETY_BACKUP_RE.match(filename):
        raise BackupValidationError("Geçersiz güvenlik yedeği dosya adı.", 400)
    if not store.backups_dir.is_dir():
        raise BackupValidationError("Güvenlik yedeği bulunamadı.", 404)
    candidate = store.backups_dir / filename
    if candidate.is_symlink():
        raise BackupValidationError("Güvenlik yedeği bulunamadı.", 404)
    try:
        resolved = candidate.resolve()
        root = store.backups_dir.resolve()
    except OSError as err:
        raise BackupValidationError("Güvenlik yedeği bulunamadı.", 404) from err
    if resolved.parent != root or not resolved.is_file():
        raise BackupValidationError("Güvenlik yedeği bulunamadı.", 404)
    return resolved


def list_safety_backups(store: DataStore) -> list[dict[str, Any]]:
    if not store.backups_dir.is_dir():
        return []
    try:
        root = store.backups_dir.resolve()
    except OSError:
        return []
    entries: list[tuple[int, str, dict[str, Any]]] = []
    for entry in store.backups_dir.iterdir():
        if not SAFE_SAFETY_BACKUP_RE.match(entry.name) or entry.is_symlink():
            continue
        try:
            resolved = entry.resolve()
            if resolved.parent != root or not resolved.is_file():
                continue
            st = resolved.stat()
        except OSError:
            continue
        entries.append(
            (
                st.st_mtime_ns,
                entry.name,
                {
                    "filename": entry.name,
                    "size_bytes": st.st_size,
                    "created_at": datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).isoformat(),
                },
            )
        )
    entries.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return [item[2] for item in entries]


def delete_safety_backup(store: DataStore, filename: str) -> bool:
    path = resolve_safety_backup_path(store, filename)
    path.unlink(missing_ok=False)
    return True


def list_quarantine_files(store: DataStore) -> list[dict[str, Any]]:
    if not store.quarantine_dir.is_dir():
        return []
    try:
        root = store.quarantine_dir.resolve()
    except OSError:
        return []
    entries: list[tuple[int, str, dict[str, Any]]] = []
    for entry in store.quarantine_dir.iterdir():
        if not SAFE_QUARANTINE_RE.match(entry.name) or entry.is_symlink():
            continue
        try:
            resolved = entry.resolve()
            if resolved.parent != root or not resolved.is_file():
                continue
            st = resolved.stat()
        except OSError:
            continue
        entries.append(
            (
                st.st_mtime_ns,
                entry.name,
                {
                    "filename": entry.name,
                    "size_bytes": st.st_size,
                    "modified_at": datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).isoformat(),
                },
            )
        )
    entries.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return [item[2] for item in entries]


def clear_quarantine_files(store: DataStore) -> int:
    if not store.quarantine_dir.is_dir():
        return 0
    try:
        root = store.quarantine_dir.resolve()
    except OSError:
        return 0
    removed = 0
    for entry in list(store.quarantine_dir.iterdir()):
        if not SAFE_QUARANTINE_RE.match(entry.name) or entry.is_symlink():
            continue
        try:
            resolved = entry.resolve()
            if resolved.parent != root or not resolved.is_file():
                continue
            resolved.unlink(missing_ok=False)
            removed += 1
        except OSError:
            continue
    return removed

