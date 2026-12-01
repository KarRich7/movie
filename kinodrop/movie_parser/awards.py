"""Award results shared by the scraper and the film-page generator."""
import hashlib
import html
import re


AWARD_TYPES = {
    'emmy': {'name':'Эмми','aliases':('Эмми','Эмми (прайм-тайм)','Primetime Emmy Awards'),'image':'assets/awards/emmy-official.jpg','art':'emmy'},
    "oscar": {"name": "Оскар", "aliases": ("Оскар", "Academy Awards"), "image": "assets/oscar/oscar-studio-poster.webp", "art": "oscar"},
    "bafta": {"name": "BAFTA", "aliases": ("BAFTA", "Британская академия"), "image": "assets/awards/bafta.jpg", "art": "bafta"},
    "golden-globes": {"name": "Золотой глобус", "aliases": ("Золотой глобус", "Golden Globes"), "image": "assets/awards/golden-globes-official.png", "art": "globes"},
    "saturn": {"name": "Сатурн", "aliases": ("Сатурн", "Saturn Awards"), "image": "assets/awards/saturn-official.png", "art": "saturn"},
    "sag": {"name": "Премия Гильдии актёров", "aliases": ("Премия Гильдии актеров", "Премия Гильдии актёров", "SAG Awards", "Screen Actors Guild Awards"), "image": "assets/awards/sag.jpg", "art": "sag"},
    "mtv": {"name": "MTV Movie Awards", "aliases": ("Премия канала «MTV»", "MTV Movie Awards", "Премия MTV"), "image": "assets/awards/mtv.jpg", "art": "mtv"},
    "georges": {"name": "Жорж", "aliases": ("Жорж", "Georges"), "image": "assets/awards/georges.jpg", "art": "georges"},
}


def plain(value):
    return html.unescape(re.sub(r"<[^>]*>", "", str(value or ""))).strip(" \n\t•").lstrip("»").strip()


def plural(count, forms):
    return forms[2] if 11 <= count % 100 <= 14 else forms[0] if count % 10 == 1 else forms[1] if 2 <= count % 10 <= 4 else forms[2]


def result_status(value):
    if value is True or str(value).lower() in {"победа", "победитель", "победы", "win", "winner"}:
        return "Победа"
    if value is False or str(value).lower() in {"номинация", "номинации", "nomination", "nominee"}:
        return "Номинация"
    return ""


def category_list(value):
    if isinstance(value, str):
        return [plain(item) for item in re.split(r"<br\s*/?>|\n", value, flags=re.I) if plain(item)]
    if not isinstance(value, (list, tuple)):
        return []
    items = [plain(item.get("category", "")) if isinstance(item, dict) else plain(item) for item in value]
    return [item for item in items if item]


def normalise_awards(found_awards):
    output = []
    used_keys = set()
    for index, award in enumerate(found_awards or []):
        if not isinstance(award, dict):
            continue
        name = plain(award.get("name")) or "Награда"
        award_id = next((key for key, info in AWARD_TYPES.items() if name.casefold() in [alias.casefold() for alias in info["aliases"]]), None)
        metadata = AWARD_TYPES.get(award_id, {})
        award_id = award_id or "award-" + hashlib.sha1(name.encode("utf-8")).hexdigest()[:10]
        results = []
        raw_results = award.get("results")
        if isinstance(raw_results, list):
            for item in raw_results:
                if isinstance(item, dict) and plain(item.get("category")):
                    results.append({"category": plain(item["category"]), "status": result_status(item.get("status"))})
        elif "wins" in award or "winners" in award or "nominations" in award:
            for field, status in [("wins" if "wins" in award else "winners", "Победа"), ("nominations", "Номинация")]:
                for category in category_list(award.get(field)):
                    if category:
                        results.append({"category": category, "status": status})
        else:
            status = result_status(award["winner"]) if isinstance(award.get("winner"), bool) else ""
            results = [{"category": category, "status": status} for category in category_list(award.get("nomination"))]
        # A title/year line on the film page is not evidence of an award.
        if not results:
            continue
        # Keep the full category list and preserve unknown legacy outcomes.
        # Two performers can be nominated in the same category. Each is a vote
        # in the result count, even when the displayed category text is identical.
        year = plain(award.get("year"))
        key = award_id + ("-" + year if re.fullmatch(r"\d{4}", year) else "")
        if key in used_keys:
            key += "-" + str(index)
        used_keys.add(key)
        counts = [(sum(item["status"] == status for item in results), forms) for status, forms in [("Победа", ("победа", "победы", "побед")), ("Номинация", ("номинация", "номинации", "номинаций")), ("", ("категория", "категории", "категорий"))]]
        summary = " · ".join(f"{count} {plural(count, forms)}" for count, forms in counts if count) or "Результаты пока не указаны"
        output.append({"key": key, "id": award_id, "name": metadata.get("name", name), "year": year,
                       "image": str(award.get("image") or metadata.get("image", "")), "art": metadata.get("art", "default"),
                       "results": results, "summary": summary})
    priorities = {key: index for index, key in enumerate(AWARD_TYPES)}
    output.sort(key=lambda award: priorities.get(award["id"], len(priorities)))
    return output


def parse_awards_text(page_text, movie_titles=()):
    """Read Kinopoisk's award/year headings and explicit result sections."""
    awards = []
    current = None
    status = ""
    remaining = None
    credit_depth = 0
    lines = [line.strip() for line in str(page_text).splitlines() if line.strip()]
    excluded = {plain(title).casefold() for title in movie_titles if plain(title)}
    for index, line in enumerate(lines):
        if re.match(r"^(?:Смотрите также|Все награды, премии|Лучшие фильмы —)", line, re.I):
            break
        heading = re.fullmatch(r"(.{2,140}?),?\s+((?:19|20)\d{2})\s*(?:год[а]?|г\.)?", line)
        if heading:
            if heading[1].rstrip(", ").casefold() in excluded:
                current, status, remaining, credit_depth = None, "", None, 0
                continue
            current = {"name": heading[1].rstrip(", "), "year": heading[2], "results": []}
            awards.append(current)
            status, remaining, credit_depth = "", None, 0
            continue
        # Some layouts put the award name and the ceremony year on two lines.
        if index + 1 < len(lines) and re.fullmatch(r"(?:19|20)\d{2}\s*(?:год[а]?|г\.)?", lines[index + 1]) and any(line.casefold() == alias.casefold() for info in AWARD_TYPES.values() for alias in info["aliases"]):
            current = {"name": line, "year": re.search(r"\d{4}", lines[index + 1])[0], "results": []}
            awards.append(current)
            status, remaining, credit_depth = "", None, 0
            continue
        section = re.fullmatch(r"(Победител[ьи]|Победы|Номинации)\s*(?:\((\d+)\))?\s*:?", line, re.I)
        if section and current:
            status = "Номинация" if section[1].lower() == "номинации" else "Победа"
            remaining = int(section[2]) if section[2] else None
            credit_depth = 0
            continue
        if current and status and remaining != 0:
            category = plain(line)
            if credit_depth or category.startswith("("):
                credit_depth = max(0, credit_depth + category.count("(") - category.count(")"))
                continue
            if not category or category.startswith(")") or re.fullmatch(r"\d+\s*(?:год)?", category):
                continue
            # Person credits are usually appended in parentheses, not categories.
            category = re.sub(r"\s+\(\s*[A-ZА-ЯЁ][^)]*\)\s*$", "", category).strip()
            current["results"].append({"category": category, "status": status})
            if remaining is not None:
                remaining -= 1
    return [award for award in awards if award["results"]]
