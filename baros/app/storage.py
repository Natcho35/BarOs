from __future__ import annotations

import asyncio
import json
import os
import shutil
import tempfile
from pathlib import Path
from typing import Any

from .models import GuestOrder, InventoryItem, MenuConfig, ProfileSettings, Recipe


class DataStore:
    """Async-safe JSON file store with atomic writes and seed initialization."""

    def __init__(self, data_dir: Path, seed_dir: Path) -> None:
        self.data_dir = data_dir
        self.seed_dir = seed_dir
        self.uploads_dir = data_dir / "uploads"
        self._lock = asyncio.Lock()

    def ensure_initialized(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.uploads_dir.mkdir(parents=True, exist_ok=True)
        for filename in ("inventory.json", "recipes.json", "profile.json", "menu.json"):
            target = self.data_dir / filename
            seed = self.seed_dir / filename
            if not target.exists() and seed.is_file():
                shutil.copy2(seed, target)
        self._sync_seed_recipes()
        orders_file = self.data_dir / "orders.json"
        if not orders_file.exists():
            self._write_json_atomic(orders_file, [])

    def _sync_seed_recipes(self) -> None:
        target = self.data_dir / "recipes.json"
        seed = self.seed_dir / "recipes.json"
        if not target.is_file() or not seed.is_file():
            return
        existing_raw = self._read_json(target, None)
        seed_raw = self._read_json(seed, None)
        if not isinstance(existing_raw, list) or not isinstance(seed_raw, list):
            return

        valid_styles = {"Klasik", "İmza", "Deneysel"}
        seed_by_id = {
            r["id"]: r
            for r in seed_raw
            if isinstance(r, dict) and isinstance(r.get("id"), str)
        }
        existing_ids: set[str] = set()
        changed = False

        for rec in existing_raw:
            if not isinstance(rec, dict):
                continue
            rid = rec.get("id")
            if isinstance(rid, str):
                existing_ids.add(rid)
            if rec.get("style") not in valid_styles:
                seed_match = seed_by_id.get(rid) if isinstance(rid, str) else None
                if seed_match and seed_match.get("style") in valid_styles:
                    rec["style"] = seed_match["style"]
                elif rec.get("source") == "ai":
                    rec["style"] = "Deneysel"
                else:
                    rec["style"] = "İmza"
                changed = True

        for seed_rec in seed_raw:
            if not isinstance(seed_rec, dict):
                continue
            rid = seed_rec.get("id")
            if isinstance(rid, str) and rid not in existing_ids:
                existing_raw.append(dict(seed_rec))
                existing_ids.add(rid)
                changed = True

        if changed:
            self._write_json_atomic(target, existing_raw)

    @staticmethod
    def _read_json(path: Path, default: Any) -> Any:
        if not path.is_file():
            return default
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return default

    @staticmethod
    def _write_json_atomic(path: Path, payload: Any) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(
            dir=str(path.parent),
            prefix=f".{path.name}.",
            suffix=".tmp",
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(payload, handle, ensure_ascii=False, indent=2)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, path)
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise

    @property
    def lock(self) -> asyncio.Lock:
        return self._lock

    def get_inventory(self) -> list[InventoryItem]:
        raw = self._read_json(self.data_dir / "inventory.json", [])
        return [InventoryItem.model_validate(item) for item in raw]

    def save_inventory(self, items: list[InventoryItem]) -> None:
        self._write_json_atomic(
            self.data_dir / "inventory.json",
            [item.model_dump() for item in items],
        )

    def get_recipes(self) -> list[Recipe]:
        raw = self._read_json(self.data_dir / "recipes.json", [])
        return [Recipe.model_validate(item) for item in raw]

    def save_recipes(self, recipes: list[Recipe]) -> None:
        self._write_json_atomic(
            self.data_dir / "recipes.json",
            [recipe.model_dump() for recipe in recipes],
        )

    def get_profile(self) -> ProfileSettings:
        raw = self._read_json(self.data_dir / "profile.json", {})
        return ProfileSettings.model_validate(raw)

    def save_profile(self, profile: ProfileSettings) -> None:
        self._write_json_atomic(self.data_dir / "profile.json", profile.model_dump())

    def get_menu(self) -> MenuConfig:
        raw = self._read_json(self.data_dir / "menu.json", {})
        return MenuConfig.model_validate(raw)

    def save_menu(self, menu: MenuConfig) -> None:
        self._write_json_atomic(self.data_dir / "menu.json", menu.model_dump())

    def get_orders(self) -> list[GuestOrder]:
        raw = self._read_json(self.data_dir / "orders.json", [])
        return [GuestOrder.model_validate(item) for item in raw]

    def save_orders(self, orders: list[GuestOrder]) -> None:
        self._write_json_atomic(
            self.data_dir / "orders.json",
            [order.model_dump() for order in orders],
        )

    def get_knowledge(self) -> dict[str, Any]:
        return self._read_json(self.seed_dir / "knowledge.json", {})
