"""Bounded XLSX values reader. Formulas and external links are never executed."""
from io import BytesIO
import zipfile
import xml.etree.ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
MAX_XLSX_BYTES = 5 * 1024 * 1024
MAX_XML_BYTES = 16 * 1024 * 1024

def worksheet(data, headers_only=False):
    if len(data) > MAX_XLSX_BYTES:
        raise ValueError("XLSX_BYTES_LIMIT")
    with zipfile.ZipFile(BytesIO(data)) as archive:
        infos = archive.infolist()
        if len(infos) > 100 or sum(info.file_size for info in infos) > MAX_XML_BYTES:
            raise ValueError("XLSX_EXPANSION_LIMIT")
        sheets = sorted(name for name in archive.namelist() if name.startswith("xl/worksheets/sheet") and name.endswith(".xml"))
        if len(sheets) != 1:
            raise ValueError("SINGLE_WORKSHEET_REQUIRED")
        root = ET.fromstring(archive.read(sheets[0]))
        rows = root.findall(".//m:sheetData/m:row", NS)
        rows = [row for row in rows if row.findall("m:c", NS)]
        if not rows or len(rows) > 15001:
            raise ValueError("XLSX_ROW_LIMIT")
        needed = set()
        for row in rows[:1] if headers_only else rows:
            for cell in row.findall("m:c", NS):
                if cell.get("t") == "s":
                    value = cell.find("m:v", NS)
                    if value is not None:
                        needed.add(int(value.text))
        strings = {}
        if needed:
            index = 0
            for _, element in ET.iterparse(archive.open("xl/sharedStrings.xml"), events=("end",)):
                if element.tag.endswith("}si"):
                    if index in needed:
                        strings[index] = "".join(element.itertext())
                    index += 1
                    if index > max(needed):
                        break
        def values(row):
            result = {}
            for cell in row.findall("m:c", NS):
                column = "".join(c for c in cell.get("r", "") if c.isalpha())
                if cell.find("m:f", NS) is not None:
                    result[column] = ""
                    continue
                value = cell.find("m:v", NS)
                inline = cell.find("m:is", NS)
                result[column] = strings.get(int(value.text), "") if cell.get("t") == "s" and value is not None else "".join(inline.itertext()) if inline is not None else value.text if value is not None else ""
            return result
        header = values(rows[0])
        if not header or len(set(header.values())) != len(header):
            raise ValueError("XLSX_HEADER_INVALID")
        if headers_only:
            return {"columns": list(header.values()), "record_count": len(rows) - 1}
        return [{header.get(column, column): value for column, value in values(row).items()} for row in rows[1:]]
