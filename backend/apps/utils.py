import django
from django.db import models

def generate_custom_id(model_class, prefix, length=3):
    """
    Generates the next unique string ID for a model using a prefix and zero-padded sequence number.
    E.g. CLT-001, LDR-0014
    """
    last_obj = model_class.objects.filter(id__startswith=prefix).order_by("-id").first()
    if last_obj:
        try:
            # Extract digits following the prefix
            num_part = last_obj.id[len(prefix):]
            num = int(num_part)
            next_num = num + 1
        except ValueError:
            next_num = 1
    else:
        next_num = 1
    
    # Generate proposed ID
    proposed_id = f"{prefix}{next_num:0{length}d}"
    
    # Double check for collision just in case (e.g. out-of-sequence IDs exist)
    while model_class.objects.filter(id=proposed_id).exists():
        next_num += 1
        proposed_id = f"{prefix}{next_num:0{length}d}"
        
    return proposed_id
