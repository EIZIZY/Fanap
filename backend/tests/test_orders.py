from __future__ import annotations

from app.orders import extract_order_ref


def test_order_ref_from_field() -> None:
    assert extract_order_ref("BZ-48219", "") == "BZ-48219"


def test_order_ref_from_body_when_field_empty() -> None:
    assert extract_order_ref("", "my order bz-77310 is late") == "BZ-77310"
    assert extract_order_ref("", "no order mentioned") is None


def test_order_ref_persian_and_arabic_indic_digits() -> None:
    assert extract_order_ref("BZ-۴۱۸۱۹۱", "") == "BZ-418191"
    assert extract_order_ref("BZ-٩٧١٩٢", "") == "BZ-97192"
    assert extract_order_ref("", "سفارش BZ-۲۵۱۹۵۸ هنوز نرسیده") == "BZ-251958"
    assert extract_order_ref("", "پیک برای BZ-٤٤٢٤١٥ نیامد") == "BZ-442415"


def test_order_ref_falls_back_to_subject() -> None:
    assert extract_order_ref("", "Please check my parcel", "Order BZ-۸۸۷۷۱") == "BZ-88771"
