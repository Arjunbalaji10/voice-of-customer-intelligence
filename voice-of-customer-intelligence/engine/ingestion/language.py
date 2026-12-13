"""Pluggable local translation boundary. No models or network downloads."""
from dataclasses import dataclass
import re
import unicodedata
from typing import Protocol

class Translator(Protocol):
    name: str
    revision: str
    def translate(self, text: str, language: str) -> str | None: ...

@dataclass
class LanguageResult:
    original_text: str
    translated_text: str | None
    detected_language: str
    translation_status: str
    model_provenance: str | None

def prepare(text, declared_language="", translator=None):
    language = declared_language.casefold()
    if re.search(r"[\u0900-\u097f]", text):
        language = "hi"
    elif re.search(r"\b(hai|nahi|mera|meri|bahut|dobara|kiya)\b", text, re.I):
        language = "hi-Latn"
    elif any(char.isalpha() and "LATIN" not in unicodedata.name(char, "") for char in text):
        language = language if language and not language.startswith("en") else "und"
    else:
        language = language or "en-unverified"
    supported = language in ("en", "en-in", "en-us", "en-gb", "en-unverified")
    if supported:
        return LanguageResult(text, None, language, "not_required" if language != "en-unverified" else "english_assumed_unverified", None)
    translated = translator.translate(text, language) if translator else None
    if translated:
        return LanguageResult(text, translated, language, "translated", f"{translator.name}:{translator.revision}")
    return LanguageResult(text, None, language, "unsupported_requires_translation", None)
