"""Rutas comunes del pipeline (Bronze → Silver → Gold)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BRONZE = ROOT / "data" / "bronze"
SILVER = ROOT / "data" / "silver"
GOLD = ROOT / "data" / "gold"
WEB = ROOT / "public" / "data"

for _p in (BRONZE, SILVER, GOLD, WEB):
    _p.mkdir(parents=True, exist_ok=True)
