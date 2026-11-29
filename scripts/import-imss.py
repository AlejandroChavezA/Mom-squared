"""Importa el directorio oficial de guarderías IMSS de 2026 desde un .xlsx local."""

import argparse
import json
import re
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile


SOURCE = "https://www.imss.gob.mx/sites/all/statics/pdf/guarderias/directorio-guarderias-2026.xlsx"
EDITION = "2026"
COLUMNS = {
    "nombre_de_unidad", "horario_de_atencion", "dom_calle", "dom_numero_ext", "dom_numero_int",
    "dom_estado", "dom_municipio", "dom_ciudad/localidad", "dom_colonia", "dom_codigo_postal",
}
TIME = r"(?:[01]\d|2[0-3]):[0-5]\d"


def read_rows(workbook):
    with ZipFile(workbook) as archive:
        strings = ElementTree.fromstring(archive.read("xl/sharedStrings.xml"))
        texts = ["".join(item.itertext()) for item in strings]
        sheet = ElementTree.fromstring(archive.read("xl/worksheets/sheet1.xml"))

    for row in sheet.findall("./{*}sheetData/{*}row"):
        fields = {}
        for cell in row.findall("{*}c"):
            column = re.match(r"[A-Z]+", cell.attrib["r"]).group()
            value = cell.findtext("{*}v", "")
            if cell.get("t") == "s":
                value = texts[int(value)]
            elif cell.get("t") == "inlineStr":
                value = "".join(cell.find("{*}is").itertext())
            fields[column] = " ".join(value.split())
        if any(fields.values()):
            yield fields


def convert(workbook):
    records = read_rows(workbook)
    headers = next(records)
    if not COLUMNS.issubset(headers.values()):
        raise ValueError("El libro no contiene las columnas del directorio IMSS de 2026.")

    rows = []
    for number, record in enumerate(records, 2):
        row = {label: record.get(column, "") for column, label in headers.items()}
        state, city, locality = row["dom_estado"], row["dom_municipio"], row["dom_ciudad/localidad"]
        name, zip_code = row["nombre_de_unidad"], row["dom_codigo_postal"]
        if not name:
            raise ValueError(f"Fila {number}: falta el nombre de la unidad.")
        if zip_code:
            if not re.fullmatch(r"[0-9]{1,5}", zip_code):
                raise ValueError(f"Fila {number}: código postal no reconocido {zip_code!r}.")
            zip_code = zip_code.zfill(5)
        start = end = ""
        if hours := row["horario_de_atencion"]:
            match = re.fullmatch(rf"({TIME})\s*[-–]\s*({TIME})", hours)
            if not match:
                raise ValueError(f"Fila {number}: revisar el horario publicado {hours!r}.")
            start, end = match.groups()

        street = " ".join(filter(None, [row["dom_calle"], row["dom_numero_ext"]]))
        parts = [street, row["dom_numero_int"], row["dom_colonia"], locality]
        if city.casefold() != locality.casefold():
            parts.append(city)
        parts.extend([zip_code, state, "México"])
        address = ", ".join(filter(None, parts))
        rows.append([state, city, locality, name, address, zip_code, start, end])
    if not rows:
        raise ValueError("El archivo no contiene guarderías.")
    return {"source": SOURCE, "edition": EDITION, "rows": rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "extras/daycares-imss.json")
    args = parser.parse_args()
    directory = convert(args.workbook)
    args.output.write_text(json.dumps(directory, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(directory['rows'])} guarderías importadas en {args.output}")
