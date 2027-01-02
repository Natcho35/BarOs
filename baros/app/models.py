from __future__ import annotations

import urllib.parse
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

StockStatus = Literal["Dolu", "Yarım", "Dipte", "Bitti"]
TrackMode = Literal["level", "count"]
RebuyFlag = Literal["none", "rebuy", "avoid"]
OrderStatus = Literal["pending", "preparing", "done", "cancelled"]
RecipeStyle = Literal["Klasik", "İmza", "Deneysel"]
RecipeCreateSource = Literal["custom", "ai"]
OrderRetentionDays = Literal[0, 1, 7, 14, 30]
ImportMode = Literal["merge", "replace"]
UiLang = Literal["tr", "en"]


def _validate_http_url(v: str) -> str:
    raw = (v or "").strip()
    if not raw:
        return ""
    if any(ch.isspace() or ord(ch) < 32 for ch in raw):
        raise ValueError("Adres http:// veya https:// ile başlamalıdır.")
    parsed = urllib.parse.urlparse(raw)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("Adres http:// veya https:// ile başlamalıdır.")
    return raw
MenuThemeStyle = Literal[
    "speakeasy",
    "paper",
    "coastal",
    "summer",
    "winter",
    "minimal",
    "mediterranean",
]
GlassType = Literal[
    "coupe", "highball", "rocks", "margarita", "flute", "wine", "hurricane",
    "raki", "beer", "mug", "shot", "tiki",
]
IceType = Literal["none", "cubes", "big_cube", "crushed"]
RimType = Literal["none", "salt", "sugar"]
GarnishType = Literal[
    "none",
    "lemon_wheel",
    "lime_wedge",
    "mint",
    "cherry",
    "orange_slice",
    "grapefruit",
    "cucumber",
    "rosemary",
    "celery",
    "jalapeno",
    "coffee_beans",
    "pineapple",
    "olive",
    "strawberry",
]


class InventoryItem(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    ingredient_key: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=100)
    brand: str = Field(default="", max_length=100)
    category: str = Field(default="Diğer", max_length=50)
    track_mode: TrackMode = "level"
    status: StockStatus = "Dolu"
    quantity: Optional[int] = Field(default=None, ge=0, le=9999)
    unit: str = Field(default="şişe", max_length=30)
    low_threshold: int = Field(default=1, ge=0, le=999)
    abv: float = Field(default=0.0, ge=0.0, le=100.0)
    notes: str = Field(default="", max_length=300)
    personal_note: str = Field(default="", max_length=300)
    rebuy_flag: RebuyFlag = "none"

    @field_validator("ingredient_key")
    @classmethod
    def normalize_key(cls, v: str) -> str:
        return v.strip().lower()


class InventoryCreate(BaseModel):
    ingredient_key: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=100)
    brand: str = Field(default="", max_length=100)
    category: str = Field(default="Diğer", max_length=50)
    track_mode: TrackMode = "level"
    status: StockStatus = "Dolu"
    quantity: Optional[int] = Field(default=None, ge=0, le=9999)
    unit: str = Field(default="şişe", max_length=30)
    low_threshold: int = Field(default=1, ge=0, le=999)
    abv: float = Field(default=0.0, ge=0.0, le=100.0)
    notes: str = Field(default="", max_length=300)
    personal_note: str = Field(default="", max_length=300)
    rebuy_flag: RebuyFlag = "none"

    @field_validator("ingredient_key")
    @classmethod
    def normalize_key(cls, v: str) -> str:
        return v.strip().lower()


class InventoryUpdate(BaseModel):
    ingredient_key: Optional[str] = Field(default=None, min_length=1, max_length=60)
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    brand: Optional[str] = Field(default=None, max_length=100)
    category: Optional[str] = Field(default=None, max_length=50)
    track_mode: Optional[TrackMode] = None
    status: Optional[StockStatus] = None
    quantity: Optional[int] = Field(default=None, ge=0, le=9999)
    unit: Optional[str] = Field(default=None, max_length=30)
    low_threshold: Optional[int] = Field(default=None, ge=0, le=999)
    abv: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    notes: Optional[str] = Field(default=None, max_length=300)
    personal_note: Optional[str] = Field(default=None, max_length=300)
    rebuy_flag: Optional[RebuyFlag] = None


class RecipeIngredient(BaseModel):
    ingredient_key: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=100)
    amount_cl: float = Field(default=0.0, ge=0.0, le=100.0)
    top_up_cl: float = Field(default=0.0, ge=0.0, le=100.0)
    display_amount: str = Field(default="", max_length=60)
    recommended_brands: list[str] = Field(default_factory=list, max_length=15)
    default_abv: float = Field(default=0.0, ge=0.0, le=100.0)
    optional: bool = False

    @field_validator("ingredient_key")
    @classmethod
    def normalize_key(cls, v: str) -> str:
        return v.strip().lower()


class TasteProfile(BaseModel):
    tatli: int = Field(default=3, ge=1, le=5)
    eksi: int = Field(default=3, ge=1, le=5)
    aci: int = Field(default=2, ge=1, le=5)
    sertlik: int = Field(default=3, ge=1, le=5)
    ferahlik: int = Field(default=3, ge=1, le=5)


class RecipeVisual(BaseModel):
    glass: GlassType = "rocks"
    colors: list[str] = Field(default_factory=lambda: ["#D99B26", "#9E5E12"], max_length=6)
    layered: bool = False
    ice: IceType = "cubes"
    foam: bool = False
    rim: RimType = "none"
    garnish: GarnishType = "none"


class Recipe(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="Özel", max_length=50)
    style: RecipeStyle = "Klasik"
    method: str = Field(default="Shake", max_length=40)
    glass: str = Field(default="Rocks", max_length=40)
    description: str = Field(default="", max_length=400)
    instructions: str = Field(default="", max_length=1200)
    adaptation_note: str = Field(default="", max_length=600)
    ice_note: str = Field(default="", max_length=120)
    garnish: str = Field(default="", max_length=160)
    story: str = Field(default="", max_length=320)
    pairing: str = Field(default="", max_length=160)
    tags: list[str] = Field(default_factory=list, max_length=20)
    techniques: list[str] = Field(default_factory=list, max_length=15)
    taste: TasteProfile = Field(default_factory=TasteProfile)
    ingredients: list[RecipeIngredient] = Field(min_length=1, max_length=30)
    visual: RecipeVisual = Field(default_factory=RecipeVisual)
    rating: Optional[int] = Field(default=None, ge=1, le=5)
    tasting_note: str = Field(default="", max_length=400)
    image_url: Optional[str] = Field(default=None, max_length=200)
    source: str = Field(default="custom", max_length=20)
    made_count: int = Field(default=0, ge=0)


class RecipeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="Özel", max_length=50)
    style: RecipeStyle = "Deneysel"
    method: str = Field(default="Shake", max_length=40)
    glass: str = Field(default="Rocks", max_length=40)
    description: str = Field(default="", max_length=400)
    instructions: str = Field(default="", max_length=1200)
    adaptation_note: str = Field(default="", max_length=600)
    ice_note: str = Field(default="", max_length=120)
    garnish: str = Field(default="", max_length=160)
    story: str = Field(default="", max_length=320)
    pairing: str = Field(default="", max_length=160)
    tags: list[str] = Field(default_factory=list, max_length=20)
    techniques: list[str] = Field(default_factory=list, max_length=15)
    taste: TasteProfile = Field(default_factory=TasteProfile)
    ingredients: list[RecipeIngredient] = Field(min_length=1, max_length=30)
    visual: RecipeVisual = Field(default_factory=RecipeVisual)
    source: RecipeCreateSource = "custom"


class RecipeUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="Özel", max_length=50)
    style: RecipeStyle = "Klasik"
    method: str = Field(default="Shake", max_length=40)
    glass: str = Field(default="Rocks", max_length=40)
    description: str = Field(default="", max_length=400)
    instructions: str = Field(default="", max_length=1200)
    adaptation_note: str = Field(default="", max_length=600)
    ice_note: str = Field(default="", max_length=120)
    garnish: str = Field(default="", max_length=160)
    story: str = Field(default="", max_length=320)
    pairing: str = Field(default="", max_length=160)
    tags: list[str] = Field(default_factory=list, max_length=20)
    techniques: list[str] = Field(default_factory=list, max_length=15)
    taste: TasteProfile = Field(default_factory=TasteProfile)
    ingredients: list[RecipeIngredient] = Field(min_length=1, max_length=30)
    visual: RecipeVisual = Field(default_factory=RecipeVisual)


class RecipeNoteUpdate(BaseModel):
    rating: Optional[int] = Field(default=None, ge=1, le=5)
    tasting_note: str = Field(default="", max_length=400)


class SubstitutionRule(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    from_key: str = Field(min_length=1, max_length=60)
    from_name: str = Field(min_length=1, max_length=100)
    to_key: str = Field(min_length=1, max_length=60)
    to_name: str = Field(min_length=1, max_length=100)
    label: str = Field(min_length=1, max_length=80)
    note: str = Field(default="", max_length=300)
    enabled: bool = True

    @field_validator("from_key", "to_key")
    @classmethod
    def normalize_key(cls, v: str) -> str:
        return v.strip().lower()


class AvoidRule(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    ingredient_key: str = Field(min_length=1, max_length=60)
    label: str = Field(min_length=1, max_length=120)
    reason: str = Field(default="", max_length=300)

    @field_validator("ingredient_key")
    @classmethod
    def normalize_key(cls, v: str) -> str:
        return v.strip().lower()


class CustomShoppingSuggestion(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=120)
    ingredient_key: str = Field(default="", max_length=60)
    category: str = Field(default="", max_length=50)
    reason: str = Field(default="", max_length=300)

    @field_validator("ingredient_key")
    @classmethod
    def normalize_key(cls, v: str) -> str:
        return v.strip().lower()


def _dedup_clean_ids(values: list[str], *, lower: bool = False, cap: int = 500) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for raw in values:
        item = str(raw or "").strip()
        if lower:
            item = item.lower()
        if not item or item in seen:
            continue
        seen.add(item)
        out.append(item[:120])
        if len(out) >= cap:
            break
    return out


class ProfileSettings(BaseModel):
    owner_name: str = Field(default="Ev Barım", max_length=80)
    preferences_note: str = Field(default="", max_length=600)
    substitutions: list[SubstitutionRule] = Field(default_factory=list, max_length=100)
    avoid_rules: list[AvoidRule] = Field(default_factory=list, max_length=100)
    hidden_suggestion_keys: list[str] = Field(default_factory=list)
    custom_shopping_suggestions: list[CustomShoppingSuggestion] = Field(default_factory=list)
    hidden_recipe_ids: list[str] = Field(default_factory=list)
    hidden_inventory_ids: list[str] = Field(default_factory=list)
    deleted_seed_recipe_ids: list[str] = Field(default_factory=list)
    deleted_seed_inventory_ids: list[str] = Field(default_factory=list)
    order_retention_days: OrderRetentionDays = 1
    last_backup_at: str = Field(default="", max_length=64)

    @field_validator("hidden_suggestion_keys")
    @classmethod
    def clean_hidden_suggestions(cls, v: list[str]) -> list[str]:
        return _dedup_clean_ids(v, lower=True, cap=200)

    @field_validator(
        "hidden_recipe_ids",
        "hidden_inventory_ids",
        "deleted_seed_recipe_ids",
        "deleted_seed_inventory_ids",
    )
    @classmethod
    def clean_hidden_entity_ids(cls, v: list[str]) -> list[str]:
        return _dedup_clean_ids(v, lower=False, cap=500)

    @field_validator("custom_shopping_suggestions")
    @classmethod
    def cap_custom_suggestions(cls, v: list[CustomShoppingSuggestion]) -> list[CustomShoppingSuggestion]:
        return v[:60]


class MenuConfig(BaseModel):
    title: str = Field(default="Bu Akşamın Menüsü", max_length=100)
    subtitle: str = Field(default="Ev Barı Özel Kokteyl Seçkisi", max_length=160)
    title_en: str = Field(default="", max_length=100)
    subtitle_en: str = Field(default="", max_length=160)
    ordering_enabled: bool = True
    custom_guest_url: str = Field(default="", max_length=250)
    recipe_ids: list[str] = Field(default_factory=list, max_length=200)
    theme_style: MenuThemeStyle = "speakeasy"

    @field_validator("custom_guest_url")
    @classmethod
    def validate_custom_guest_url(cls, v: str) -> str:
        return _validate_http_url(v)


class GuestOrder(BaseModel):
    id: str
    recipe_id: str
    recipe_name: str
    guest_name: str
    note: str = ""
    status: OrderStatus = "pending"
    created_at: str


class OrderCreateRequest(BaseModel):
    recipe_id: str = Field(min_length=1, max_length=80)
    guest_name: str = Field(min_length=1, max_length=40)
    note: str = Field(default="", max_length=120)


class OrderStatusUpdate(BaseModel):
    status: OrderStatus


class ChatHistoryItem(BaseModel):
    role: Literal["user", "model"]
    text: str = Field(max_length=2000)


class BartenderChatRequest(BaseModel):
    message: str = Field(default="", max_length=1500)
    model: Optional[str] = Field(default=None, max_length=100)
    active_recipe_id: Optional[str] = Field(default=None, max_length=80)
    history: list[ChatHistoryItem] = Field(default_factory=list, max_length=30)
    image_base64: Optional[str] = Field(default=None, max_length=11_000_000)
    image_mime_type: Optional[str] = Field(default=None, max_length=40)
    lang: UiLang = "tr"


class BartenderStructuredRecipe(BaseModel):
    name: str
    category: str = "Özel"
    style: RecipeStyle = "Deneysel"
    method: str = "Shake"
    glass: str = "Rocks"
    description: str = ""
    instructions: str = ""
    adaptation_note: str = ""
    ice_note: str = ""
    garnish: str = ""
    story: str = ""
    pairing: str = ""
    tags: list[str] = Field(default_factory=list)
    techniques: list[str] = Field(default_factory=list)
    taste: TasteProfile = Field(default_factory=TasteProfile)
    ingredients: list[RecipeIngredient] = Field(default_factory=list)
    visual: RecipeVisual = Field(default_factory=RecipeVisual)


class BartenderStructuredReply(BaseModel):
    reply: str
    suggested_recipe: Optional[BartenderStructuredRecipe] = None


class ShoppingItem(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    ingredient_key: str = Field(default="", max_length=60)
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="", max_length=50)
    note: str = Field(default="", max_length=200)
    checked: bool = False
    created_at: str = Field(default="", max_length=60)

    @field_validator("ingredient_key")
    @classmethod
    def normalize_key(cls, v: str) -> str:
        return v.strip().lower()


class ShoppingCreate(BaseModel):
    ingredient_key: str = Field(default="", max_length=60)
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="", max_length=50)
    note: str = Field(default="", max_length=200)

    @field_validator("ingredient_key")
    @classmethod
    def normalize_key(cls, v: str) -> str:
        return v.strip().lower()


class ShoppingUpdate(BaseModel):
    checked: Optional[bool] = None
    note: Optional[str] = Field(default=None, max_length=200)


class QuickStockRequest(BaseModel):
    ingredient_keys: list[str] = Field(min_length=1, max_length=60)


class ProfileExportBundle(BaseModel):
    format: Literal["baros-profile-v1"] = "baros-profile-v1"
    exported_at: str = ""
    profile: ProfileSettings
    inventory: list[InventoryItem] = Field(max_length=1000)
    custom_recipes: list[Recipe] = Field(default_factory=list, max_length=500)
    recipe_overrides: list[Recipe] = Field(default_factory=list, max_length=500)
    recipe_notes: dict[str, RecipeNoteUpdate] = Field(default_factory=dict)
    made_counts: dict[str, int] = Field(default_factory=dict)
    menu: Optional[MenuConfig] = None
    menu_presets: list["MenuPreset"] = Field(default_factory=list, max_length=60)
    shopping: list[ShoppingItem] = Field(default_factory=list, max_length=500)
    recipe_images: dict[str, str] = Field(default_factory=dict)

    @field_validator("recipe_images")
    @classmethod
    def clean_recipe_images(cls, v: dict[str, str]) -> dict[str, str]:
        out: dict[str, str] = {}
        for raw_k, raw_v in v.items():
            k = str(raw_k or "").strip()
            val = str(raw_v or "").strip()
            if not k or not val:
                continue
            out[k[:80]] = val[:200]
            if len(out) >= 500:
                break
        return out


class MenuPreset(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=80)
    title: str = Field(default="Bu Akşamın Menüsü", max_length=100)
    subtitle: str = Field(default="", max_length=160)
    title_en: str = Field(default="", max_length=100)
    subtitle_en: str = Field(default="", max_length=160)
    theme_style: MenuThemeStyle = "speakeasy"
    recipe_ids: list[str] = Field(default_factory=list, max_length=200)
    built_in: bool = False
    created_at: str = Field(default="", max_length=60)


class MenuPresetCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    title: str = Field(default="Bu Akşamın Menüsü", max_length=100)
    subtitle: str = Field(default="", max_length=160)
    title_en: str = Field(default="", max_length=100)
    subtitle_en: str = Field(default="", max_length=160)
    theme_style: MenuThemeStyle = "speakeasy"
    recipe_ids: list[str] = Field(default_factory=list, max_length=200)
