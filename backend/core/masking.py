"""Field-level sensitive data masking for PII and statutory identifiers.

Complies with the Digital Personal Data Protection Act (DPDPA) 2023 principles
of data minimization, purpose limitation, and role-based field redaction.
Identifiers covered:
  - PAN (Permanent Account Number)
  - GSTIN (Goods & Services Tax Identification Number)
  - DIN (Director Identification Number)
  - Personal contact data (email addresses, phone numbers)
"""

import re
from typing import Any, Dict, List, Optional, Union


def mask_pan(pan: Optional[str]) -> Optional[str]:
    """Mask Indian Permanent Account Number (PAN).

    Format: 5 alphabets + 4 digits + 1 alphabet (e.g., ABCDE1234F)
    Redacted output: ABCDE****F or AB*******F
    """
    if not pan:
        return pan
    pan_str = str(pan).strip()
    if len(pan_str) == 10:
        return f"{pan_str[:2]}******{pan_str[-2:]}"
    if len(pan_str) > 4:
        return f"{pan_str[:2]}{'*' * (len(pan_str) - 3)}{pan_str[-1]}"
    return "********"


def mask_gstin(gstin: Optional[str]) -> Optional[str]:
    """Mask Indian GSTIN identifier.

    Format: 2 digits (state) + 10 chars (PAN) + 3 entity/check chars (15 total)
    Redacted output: Preserves state code and last 2 check characters.
    Example: 18AAACH2702H1Z1 -> 18***********Z1
    """
    if not gstin:
        return gstin
    gstin_str = str(gstin).strip()
    if len(gstin_str) == 15:
        return f"{gstin_str[:2]}{'*' * 11}{gstin_str[-2:]}"
    if len(gstin_str) > 4:
        return f"{gstin_str[:2]}{'*' * (len(gstin_str) - 4)}{gstin_str[-2:]}"
    return "************"


def mask_din(din: Optional[str]) -> Optional[str]:
    """Mask Director Identification Number (DIN).

    Format: 8 numeric digits (e.g. 01234567)
    Redacted output: ******67
    """
    if not din:
        return din
    din_str = str(din).strip()
    if len(din_str) >= 8:
        return f"{'*' * (len(din_str) - 2)}{din_str[-2:]}"
    if len(din_str) > 2:
        return f"{'*' * (len(din_str) - 2)}{din_str[-2:]}"
    return "******"


def mask_email(email: Optional[str]) -> Optional[str]:
    """Mask email address.

    Example: user.name@procurement.gov.in -> u***e@procurement.gov.in
    """
    if not email:
        return email
    email_str = str(email).strip()
    if "@" not in email_str:
        return "******"
    local_part, domain = email_str.split("@", 1)
    if len(local_part) <= 2:
        masked_local = f"{local_part[0]}*" if local_part else "*"
    else:
        masked_local = f"{local_part[0]}{'*' * min(len(local_part) - 2, 5)}{local_part[-1]}"
    return f"{masked_local}@{domain}"


def mask_phone(phone: Optional[str]) -> Optional[str]:
    """Mask telephone / mobile contact number.

    Example: +91 9876543210 -> +91 ********10
    """
    if not phone:
        return phone
    phone_str = str(phone).strip()
    digits = re.sub(r"\D", "", phone_str)
    if len(digits) >= 10:
        return f"+91 ********{digits[-2:]}"
    if len(phone_str) > 4:
        return f"{phone_str[:2]}{'*' * (len(phone_str) - 4)}{phone_str[-2:]}"
    return "**********"


def apply_role_masking(payload: Union[Dict[str, Any], List[Any]], role: str) -> Union[Dict[str, Any], List[Any]]:
    """Recursively mask sensitive fields in response payload based on user role.

    - administrator, senior_auditor: Unmasked (full access for senior review)
    - auditor: Partially masked (PAN, personal phone masked; GSTIN visible for audit matching)
    - public: Fully masked (all PII, PAN, GSTIN, DIN, email, phone redacted)
    """
    normalized_role = (role or "public").lower().strip()
    if normalized_role in ("administrator", "admin", "senior_auditor", "senior auditor"):
        return payload

    if isinstance(payload, list):
        return [apply_role_masking(item, role) for item in payload]

    if not isinstance(payload, dict):
        return payload

    masked = dict(payload)
    is_public = normalized_role in ("public", "anonymous")

    # Identifiers
    if "pan" in masked and masked["pan"]:
        masked["pan"] = mask_pan(masked["pan"])

    if "gstin" in masked and masked["gstin"]:
        masked["gstin"] = mask_gstin(masked["gstin"]) if is_public else masked["gstin"]

    if "din" in masked and masked["din"]:
        masked["din"] = mask_din(masked["din"])

    # Contact details
    if "contact_email" in masked and masked["contact_email"]:
        masked["contact_email"] = mask_email(masked["contact_email"])

    if "contact_phone" in masked and masked["contact_phone"]:
        masked["contact_phone"] = mask_phone(masked["contact_phone"])

    if "email" in masked and masked["email"] and is_public:
        masked["email"] = mask_email(masked["email"])

    if "phone" in masked and masked["phone"]:
        masked["phone"] = mask_phone(masked["phone"])

    # Recurse for nested objects (e.g. buyer detail stats, items, etc.)
    for key, value in list(masked.items()):
        if isinstance(value, (dict, list)):
            masked[key] = apply_role_masking(value, role)

    return masked
