"""Duration values shared by series sources and the generated page."""
import re


def parse_runtime(value):
    if isinstance(value,(int,float)) and not isinstance(value,bool):
        return (round(value),round(value)) if 0<value<600 else (None,None)
    text=str(value or '').strip().lower()
    if re.fullmatch(r'\d{1,3}',text):
        total=int(text)
        return (total,total) if 0<total<600 else (None,None)
    interval=re.search(r'(\d{1,3})\s*[–—-]\s*(\d{1,3})\s*(?:мин|m\b)',text)
    if interval:
        low,high=sorted(map(int,interval.groups()))
        return (low,high) if 0<low<=high<600 else (None,None)
    hours=re.search(r'(\d+)\s*(?:h|ч)',text)
    minutes=re.search(r'(\d+)\s*(?:m|мин)',text)
    if hours or minutes:
        total=(int(hours[1])*60 if hours else 0)+(int(minutes[1]) if minutes else 0)
        return (total,total) if 0<total<600 else (None,None)
    return (None,None)


def duration_bounds(item):
    values=[]
    for episode in item.get('episodes',[]):
        for field in ('runtime_min','runtime_max','runtime'):
            value=episode.get(field)
            if isinstance(value,(int,float)) and not isinstance(value,bool) and 0<value<600:
                values.append(round(value))
    if not values:
        for field in ('runtime_min','runtime_max','runtime'):
            low,high=parse_runtime(item.get(field))
            if low: values.extend([low,high])
    return (min(values),max(values)) if values else (None,None)


def duration_text(item):
    low,high=duration_bounds(item)
    return (f'{low}–{high} мин' if low!=high else f'{low} мин') if low else ''


def update_duration(item):
    low,high=duration_bounds(item)
    if low:
        item.update(runtime_min=low,runtime_max=high,runtime_range=duration_text(item))
    return item
