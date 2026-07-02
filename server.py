# ==========================================================================
# Goodyear ASRS Dashboard - Python Scraping Proxy Server
# ==========================================================================

import http.server
import socketserver
import urllib.request
import urllib.parse
import re
import json
import os
import sys
import time
from urllib.parse import urlparse, parse_qs
from datetime import datetime, date, timedelta
import concurrent.futures
import threading

PORT = 8050

# Fallback high quality mock data in case of offline/timeout
MOCK_DATA = {
    'manana': {
        'labels': ["06:00", "07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00"],
        'entrada': [5.8, 6.5, 8.2, 7.5, 6.0, 7.8, 6.4, 5.9, 4.8],
        'salida': [4.5, 5.2, 7.0, 7.8, 6.2, 6.8, 6.0, 5.5, 4.2]
    },
    'tarde': {
        'labels': ["14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"],
        'entrada': [7.2, 8.8, 7.5, 6.0, 6.8, 9.5, 8.9, 7.4, 5.5],
        'salida': [6.0, 7.5, 8.0, 6.5, 5.8, 8.2, 9.4, 7.5, 5.0]
    },
    'noche': {
        'labels': ["22:00", "23:00", "00:00", "01:00", "02:00", "03:00", "04:00", "05:00", "06:00"],
        'entrada': [5.5, 4.8, 8.6, 9.2, 8.8, 8.8, 4.5, 5.0, 5.8],
        'salida': [4.0, 3.5, 5.5, 5.1, 5.6, 5.4, 3.8, 4.2, 4.8]
    }
}

# High-fidelity mock ASRS Crane aisle data matching the corporate logs structure
MOCK_CRANES = {
    'manana': {
        '1': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '2': {'efficiency': 99.5, 'stopped_minutes': 2, 'stopped_time_str': '2 min', 'status': 'Running'},
        '3': {'efficiency': 95.0, 'stopped_minutes': 22, 'stopped_time_str': '22 min', 'status': 'Running'},
        '4': {'efficiency': 0.5, 'stopped_minutes': 437, 'stopped_time_str': '437 min', 'status': 'Stopped'},
        '5': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '6': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '7': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '8': {'efficiency': 97.9, 'stopped_minutes': 9, 'stopped_time_str': '9 min', 'status': 'Running'},
        '9': {'efficiency': 98.9, 'stopped_minutes': 5, 'stopped_time_str': '5 min', 'status': 'Running'},
        '10': {'efficiency': 99.3, 'stopped_minutes': 3, 'stopped_time_str': '3 min', 'status': 'Running'},
        '11': {'efficiency': 94.1, 'stopped_minutes': 26, 'stopped_time_str': '26 min', 'status': 'Running'}
    },
    'tarde': {
        '1': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '2': {'efficiency': 99.5, 'stopped_minutes': 2, 'stopped_time_str': '2 min', 'status': 'Running'},
        '3': {'efficiency': 95.0, 'stopped_minutes': 22, 'stopped_time_str': '22 min', 'status': 'Running'},
        '4': {'efficiency': 0.5, 'stopped_minutes': 437, 'stopped_time_str': '437 min', 'status': 'Stopped'},
        '5': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '6': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '7': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '8': {'efficiency': 97.9, 'stopped_minutes': 9, 'stopped_time_str': '9 min', 'status': 'Running'},
        '9': {'efficiency': 98.9, 'stopped_minutes': 5, 'stopped_time_str': '5 min', 'status': 'Running'},
        '10': {'efficiency': 99.3, 'stopped_minutes': 3, 'stopped_time_str': '3 min', 'status': 'Running'},
        '11': {'efficiency': 94.1, 'stopped_minutes': 26, 'stopped_time_str': '26 min', 'status': 'Running'}
    },
    'noche': {
        '1': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '2': {'efficiency': 99.5, 'stopped_minutes': 2, 'stopped_time_str': '2 min', 'status': 'Running'},
        '3': {'efficiency': 95.0, 'stopped_minutes': 22, 'stopped_time_str': '22 min', 'status': 'Running'},
        '4': {'efficiency': 0.5, 'stopped_minutes': 437, 'stopped_time_str': '437 min', 'status': 'Stopped'},
        '5': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '6': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '7': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        '8': {'efficiency': 97.9, 'stopped_minutes': 9, 'stopped_time_str': '9 min', 'status': 'Running'},
        '9': {'efficiency': 98.9, 'stopped_minutes': 5, 'stopped_time_str': '5 min', 'status': 'Running'},
        '10': {'efficiency': 99.3, 'stopped_minutes': 3, 'stopped_time_str': '3 min', 'status': 'Running'},
        '11': {'efficiency': 94.1, 'stopped_minutes': 26, 'stopped_time_str': '26 min', 'status': 'Running'}
    }
}

MOCK_MACHINES = {
    'manana': {
        # Cranes
        'L504-CRANE01': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        'L504-CRANE02': {'efficiency': 99.5, 'stopped_minutes': 2, 'stopped_time_str': '2 min', 'status': 'Running'},
        'L504-CRANE03': {'efficiency': 95.0, 'stopped_minutes': 22, 'stopped_time_str': '22 min', 'status': 'Running'},
        'L504-CRANE04': {'efficiency': 0.5, 'stopped_minutes': 437, 'stopped_time_str': '437 min', 'status': 'Stopped'},
        'L504-CRANE05': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        'L504-CRANE06': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        'L504-CRANE07': {'efficiency': 100.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        'L504-CRANE08': {'efficiency': 97.9, 'stopped_minutes': 9, 'stopped_time_str': '9 min', 'status': 'Running'},
        'L504-CRANE09': {'efficiency': 98.9, 'stopped_minutes': 5, 'stopped_time_str': '5 min', 'status': 'Running'},
        'L504-CRANE10': {'efficiency': 99.3, 'stopped_minutes': 3, 'stopped_time_str': '3 min', 'status': 'Running'},
        'L504-CRANE11': {'efficiency': 94.1, 'stopped_minutes': 26, 'stopped_time_str': '26 min', 'status': 'Running'},
        # Horseshoes
        'L504-HS400B': {'efficiency': 92.4, 'stopped_minutes': 48, 'stopped_time_str': '48 min', 'status': 'Running'},
        'L504-HS500A': {'efficiency': 95.0, 'stopped_minutes': 24, 'stopped_time_str': '24 min', 'status': 'Running'},
        'L504-HS500B': {'efficiency': 96.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        'L504-HS600A': {'efficiency': 94.6, 'stopped_minutes': 30, 'stopped_time_str': '30 min', 'status': 'Running'},
        'L504-HS600B': {'efficiency': 97.1, 'stopped_minutes': 12, 'stopped_time_str': '12 min', 'status': 'Running'},
        # Robots
        'L504-400B': {'efficiency': 91.8, 'stopped_minutes': 54, 'stopped_time_str': '54 min', 'status': 'Running'},
        'L504-500A': {'efficiency': 96.0, 'stopped_minutes': 18, 'stopped_time_str': '18 min', 'status': 'Running'},
        'L504-500B': {'efficiency': 94.8, 'stopped_minutes': 24, 'stopped_time_str': '24 min', 'status': 'Running'},
        'L504-600A': {'efficiency': 95.0, 'stopped_minutes': 12, 'stopped_time_str': '12 min', 'status': 'Running'},
        'L504-600B': {'efficiency': 95.5, 'stopped_minutes': 18, 'stopped_time_str': '18 min', 'status': 'Running'},
        'L504-LOAD-ROBOT-1': {'efficiency': 96.7, 'stopped_minutes': 12, 'stopped_time_str': '12 min', 'status': 'Running'},
        'L504-LOAD-ROBOT-2': {'efficiency': 94.1, 'stopped_minutes': 36, 'stopped_time_str': '36 min', 'status': 'Running'},
        'L504-UNLOAD-ROBOT-1': {'efficiency': 98.2, 'stopped_minutes': 6, 'stopped_time_str': '6 min', 'status': 'Running'},
        'L504-UNLOAD-ROBOT-2': {'efficiency': 95.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        # Plummers
        'L504-PLMT01': {'efficiency': 93.4, 'stopped_minutes': 36, 'stopped_time_str': '36 min', 'status': 'Running'},
        'L504-PLMT02': {'efficiency': 92.0, 'stopped_minutes': 48, 'stopped_time_str': '48 min', 'status': 'Running'},
        'L504-PLMT03': {'efficiency': 94.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        'L504-PLMT04': {'efficiency': 95.0, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'},
        'L504-SERVIDORES': {'efficiency': 99.9, 'stopped_minutes': 0, 'stopped_time_str': '0 min', 'status': 'Running'}
    }
}
MOCK_MACHINES['tarde'] = MOCK_MACHINES['manana']
MOCK_MACHINES['noche'] = MOCK_MACHINES['manana']

def scrape_interval(start_date, start_hour, end_date, end_hour):
    str_ts = f"{start_date.strftime('%Y/%m/%d')} {start_hour}:00"
    end_ts = f"{end_date.strftime('%Y/%m/%d')} {end_hour}:00"
    
    url = f"http://10.107.194.62/sbs/reports/order_compliance.php?byheader=0&sortby=order_num&sortorder=ASC&str_ts={urllib.parse.quote(str_ts)}&end_ts={urllib.parse.quote(end_ts)}"
    
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=3) as response:
            html = response.read().decode('utf-8', errors='ignore')
        
        tables = re.findall(r'<TABLE[^>]*>([\s\S]*?)</TABLE>', html, re.IGNORECASE)
        for table in tables:
            if "Inbound Tires" in table and "Outbound CV31 Tires" in table:
                rows = re.findall(r'<TR[^>]*>([\s\S]*?)</TR>', table, re.IGNORECASE)
                for row in rows:
                    cells = re.findall(r'<TD[^>]*>([\s\S]*?)</TD>', row, re.IGNORECASE)
                    cleaned_cells = [re.sub(r'<[^>]*>', '', c).strip() for c in cells]
                    if cleaned_cells and len(cleaned_cells) >= 9:
                        try:
                            float(cleaned_cells[0])
                            inbound = float(cleaned_cells[6])
                            outbound = float(cleaned_cells[8])
                            return {
                                'label': start_hour,
                                'entrada': inbound,
                                'salida': outbound,
                                'success': True
                            }
                        except ValueError:
                            continue
    except Exception as e:
        print(f"Error scraping {str_ts} to {end_ts}: {e}")
        
    return {
        'label': start_hour,
        'entrada': 0,
        'salida': 0,
        'success': False
    }

def resolve_machine_id(input_id):
    if not input_id:
        return None
    input_id = input_id.upper().strip()
    
    # Direct match with L504-
    if input_id.startswith("L504-"):
        return input_id.replace(" ", "-")
        
    # Horseshoes
    if "HS" in input_id:
        for val in ["400B", "500A", "500B", "600A", "600B"]:
            if val in input_id:
                return f"L504-HS{val}"
                
    # Press Robots
    for val in ["400B", "500A", "500B", "600A", "600B"]:
        if val in input_id:
            return f"L504-{val}"
            
    # Plummers
    for val in ["PLMT01", "PLMT02", "PLMT03", "PLMT04"]:
        if val in input_id:
            return f"L504-{val}"
            
    # Cranes
    for i in range(1, 12):
        crane_short = f"CRANE{i:02d}"
        if crane_short in input_id or f"CRANE{i}" in input_id:
            return f"L504-CRANE{i:02d}"
            
    return None

def scrape_crane_history(start_ts, end_ts):
    url = f"http://10.107.194.62/sbs/reports/gtasrs_aisle_history.php?byheader=0&run=1&sortby=&sortorder=ASC&str_ts={urllib.parse.quote(start_ts)}&end_ts={urllib.parse.quote(end_ts)}"
    
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=3) as response:
            html = response.read().decode('utf-8', errors='ignore')
            
        # Robust parsing of all input tags
        inputs = re.findall(r"<INPUT([^>]*?)>", html, re.IGNORECASE)
        aisles_data = {}
        machines_data = {}
        for inp_attrs in inputs:
            # Try to find the id attribute
            id_match = re.search(r"id=['\"](.*?)['\"]", inp_attrs, re.IGNORECASE)
            val_match = re.search(r"value=['\"](.*?)['\"]", inp_attrs, re.IGNORECASE)
            
            if id_match and val_match:
                raw_id = id_match.group(1)
                val_str = val_match.group(1)
                
                # Check if it's an aisle (Crane)
                aisle_match = re.match(r"aisle_(\d+)", raw_id, re.IGNORECASE)
                resolved_id = None
                aisle_num = None
                
                if aisle_match:
                    num_val = int(aisle_match.group(1))
                    aisle_num = str(num_val) # Normalized to no leading zeros (e.g. "9")
                    resolved_id = f"L504-CRANE{num_val:02d}" # Standard L504 format (e.g. L504-CRANE09)
                else:
                    resolved_id = resolve_machine_id(raw_id)
                
                # Parse metrics from value attribute
                val_str = val_str.replace('&#10;', '\n').replace('&nbsp;', ' ')
                lines = [line.strip() for line in val_str.replace('\r', '').split('\n') if line.strip()]
                
                if len(lines) < 3:
                    lines = [line.strip() for line in re.split(r'\s+', val_str.strip()) if line.strip()]
                    
                pct = 0.0
                mins = 0
                if len(lines) >= 3:
                    try:
                        pct_match = re.search(r"([\d.]+)\s*%", lines[1])
                        if pct_match:
                            pct = float(pct_match.group(1))
                        else:
                            pct = float(lines[1].replace('%', '').strip())
                        
                        time_str = lines[2].lower()
                        if 'h' in time_str:
                            hours_match = re.search(r"([\d.]+)", time_str)
                            if hours_match:
                                mins = int(float(hours_match.group(1)) * 60)
                        else:
                            mins_match = re.search(r"([\d.]+)", time_str)
                            if mins_match:
                                mins = int(float(mins_match.group(1)))
                    except ValueError:
                        pass
                elif len(lines) >= 2:
                    try:
                        pct_match = re.search(r"([\d.]+)\s*%", lines[1])
                        if pct_match:
                            pct = float(pct_match.group(1))
                        else:
                            pct = float(lines[1].replace('%', '').strip())
                    except ValueError:
                        pass
                        
                efficiency = round(100.0 - pct, 1)
                
                # Check button class for active failure status
                is_stopped = False
                class_match = re.search(r"class=['\"](.*?)['\"]", inp_attrs, re.IGNORECASE)
                if class_match:
                    is_stopped = 'display_bad' in class_match.group(1).lower()
                else:
                    is_stopped = pct > 20.0
                
                machine_status = {
                    'efficiency': efficiency,
                    'stopped_minutes': mins,
                    'stopped_time_str': f"{mins} min" if mins < 60 else f"{round(mins / 60, 1)}h",
                    'status': "Stopped" if is_stopped else "Running"
                }
                
                if aisle_num:
                    aisles_data[aisle_num] = machine_status
                
                if resolved_id:
                    machines_data[resolved_id] = machine_status
            
        if len(machines_data) > 0 or len(aisles_data) > 0:
            return {'cranes': aisles_data, 'machines': machines_data, 'success': True}
            
    except Exception as e:
        print(f"Error scraping ASRS crane history: {e}")
        
    return {'cranes': {}, 'machines': {}, 'success': False}

# Cache for spare parts inventory
SPARE_CACHE = {
    'data': None,
    'expiry': 0
}

HANDOVER_FILE = "handover_data.json"
handover_lock = threading.Lock()

def get_handover_data():
    with handover_lock:
        try:
            with open(HANDOVER_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {
                "sbsData": {},
                "ubtNbsEdits": {},
                "machineMaintenance": {}
            }

def update_handover_data(category, key, value):
    with handover_lock:
        try:
            with open(HANDOVER_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            data = {
                "sbsData": {},
                "ubtNbsEdits": {},
                "machineMaintenance": {}
            }
            
        for cat in ["sbsData", "ubtNbsEdits", "machineMaintenance"]:
            if cat not in data:
                data[cat] = {}
                
        if category in data:
            data[category][key] = value
            
        try:
            with open(HANDOVER_FILE, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
        except Exception as e:
            print(f"Error saving handover data file: {e}")
            
        return data

def get_all_codes_from_file():
    try:
        with open("sparePartsData.js", "r", encoding="utf-8") as f:
            content = f.read()
        codes = re.findall(r'"codigo":\s*"(.*?)"', content)
        clean_codes = set()
        for c in codes:
            c_clean = c.strip().upper()
            if c_clean.startswith("CC") and len(c_clean) > 2:
                if "/" in c_clean:
                    for sub in c_clean.split("/"):
                        sub_clean = sub.strip()
                        if sub_clean.startswith("CC") and len(sub_clean) > 2:
                            clean_codes.add(sub_clean)
                else:
                    clean_codes.add(c_clean)
        return list(clean_codes)
    except Exception as e:
        print(f"Error reading codes from file: {e}")
        return []

def fetch_stock_for_code(code):
    url = "http://10.107.194.72/ingenieria/spare_parts/asset/php/get_spare.php"
    payload = {
        "bus": code,
        "cod": "true",
        "des": "false"
    }
    data = urllib.parse.urlencode(payload).encode('utf-8')
    try:
        req = urllib.request.Request(url, data=data, headers={
            'User-Agent': 'Mozilla/5.0',
            'Content-Type': 'application/x-www-form-urlencoded'
        })
        with urllib.request.urlopen(req, timeout=3) as response:
            body = response.read().decode('utf-8', errors='ignore')
        parsed = json.loads(body)
        if isinstance(parsed, list) and len(parsed) > 0:
            return parsed[0]
    except Exception as e:
        pass
    return None

def get_spare_inventory_cached():
    import time
    now = time.time()
    if SPARE_CACHE['data'] is not None and SPARE_CACHE['expiry'] > now:
        return SPARE_CACHE['data']
        
    codes = get_all_codes_from_file()
    if not codes:
        return []
        
    results = []
    # Fetch in parallel using ThreadPoolExecutor
    with concurrent.futures.ThreadPoolExecutor(max_workers=25) as executor:
        future_to_code = {executor.submit(fetch_stock_for_code, code): code for code in codes}
        for future in concurrent.futures.as_completed(future_to_code):
            res = future.result()
            if res:
                results.append(res)
                
    SPARE_CACHE['data'] = results
    SPARE_CACHE['expiry'] = now + 45 # Cache for 45 seconds
    return results

class DashboardHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        parsed_url = urlparse(self.path)
        if parsed_url.path == '/api/rates':
            query = parse_qs(parsed_url.query)
            shift = query.get('shift', ['tarde'])[0]
            
            if shift not in ['manana', 'tarde', 'noche']:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b'{"error": "Invalid shift"}')
                return
                
            # Get current date
            now = datetime.now()
            today_date = now.date()
            yesterday_date = today_date - timedelta(days=1)
            
            # Map out intervals
            intervals = []
            if shift == 'manana':
                hours = ["06:00", "07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00"]
                for i in range(len(hours) - 1):
                    intervals.append((today_date, hours[i], today_date, hours[i+1]))
            elif shift == 'tarde':
                hours = ["14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"]
                for i in range(len(hours) - 1):
                    intervals.append((today_date, hours[i], today_date, hours[i+1]))
            elif shift == 'noche':
                hours = ["22:00", "23:00", "00:00", "01:00", "02:00", "03:00", "04:00", "05:00", "06:00"]
                for i in range(len(hours) - 1):
                    if now.hour >= 22:
                        # Night shift that starts today (starts today, ends tomorrow)
                        tomorrow_date = today_date + timedelta(days=1)
                        s_date = today_date if hours[i] in ['22:00', '23:00'] else tomorrow_date
                        e_date = today_date if hours[i+1] in ['23:00'] else tomorrow_date
                        if hours[i] == '23:00' and hours[i+1] == '00:00':
                            s_date = today_date
                            e_date = tomorrow_date
                    else:
                        # Night shift that started yesterday (starts yesterday, ends today)
                        s_date = yesterday_date if hours[i] in ['22:00', '23:00'] else today_date
                        e_date = yesterday_date if hours[i+1] in ['23:00'] else today_date
                        if hours[i] == '23:00' and hours[i+1] == '00:00':
                            s_date = yesterday_date
                            e_date = today_date
                    intervals.append((s_date, hours[i], e_date, hours[i+1]))
            
            # Validate which intervals are in the future
            to_scrape = []
            scraped_results = {}
            
            for s_d, s_h, e_d, e_h in intervals:
                start_dt = datetime.combine(s_d, datetime.strptime(s_h, '%H:%M').time())
                if start_dt > now:
                    scraped_results[s_h] = {'entrada': 0, 'salida': 0, 'success': True}
                else:
                    to_scrape.append((s_d, s_h, e_d, e_h))
            
            # Scrape active intervals in parallel
            if to_scrape:
                with concurrent.futures.ThreadPoolExecutor(max_workers=len(to_scrape)) as executor:
                    futures = [executor.submit(scrape_interval, *item) for item in to_scrape]
                    for future in concurrent.futures.as_completed(futures):
                        res = future.result()
                        scraped_results[res['label']] = res
            
            # Check success rate
            success_count = sum(1 for r in scraped_results.values() if r.get('success', False))
            
            # If completely offline, serve mock data gracefully
            if success_count == 0 and len(to_scrape) > 0:
                print("All scrapes failed. Serving offline fallback mock data.")
                response_data = MOCK_DATA[shift]
                response_data['is_real_data'] = False
            else:
                # Format final JSON
                labels = []
                entrada = []
                salida = []
                for s_d, s_h, e_d, e_h in intervals:
                    labels.append(s_h)
                    res = scraped_results.get(s_h, {'entrada': 0, 'salida': 0})
                    entrada.append(res['entrada'])
                    salida.append(res['salida'])
                
                response_data = {
                    'labels': labels,
                    'entrada': entrada,
                    'salida': salida,
                    'is_real_data': True
                }
            
            # Send HTTP Headers & Body
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps(response_data).encode('utf-8'))
            
        elif parsed_url.path == '/api/cranes':
            query = parse_qs(parsed_url.query)
            shift = query.get('shift', ['tarde'])[0]
            
            if shift not in ['manana', 'tarde', 'noche']:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b'{"error": "Invalid shift"}')
                return
                
            # Get date bounds matching shift
            now = datetime.now()
            today_date = now.date()
            yesterday_date = today_date - timedelta(days=1)
            tomorrow_date = today_date + timedelta(days=1)
            
            if shift == 'manana':
                str_ts = f"{today_date.strftime('%Y/%m/%d')} 06:00:02"
                end_ts = f"{today_date.strftime('%Y/%m/%d')} 14:00:00"
            elif shift == 'tarde':
                str_ts = f"{today_date.strftime('%Y/%m/%d')} 14:00:02"
                end_ts = f"{today_date.strftime('%Y/%m/%d')} 22:00:00"
            elif shift == 'noche':
                if now.hour >= 22:
                    str_ts = f"{today_date.strftime('%Y/%m/%d')} 22:00:02"
                    end_ts = f"{tomorrow_date.strftime('%Y/%m/%d')} 06:00:00"
                else:
                    str_ts = f"{yesterday_date.strftime('%Y/%m/%d')} 22:00:02"
                    end_ts = f"{today_date.strftime('%Y/%m/%d')} 06:00:00"
            
            result = scrape_crane_history(str_ts, end_ts)
            
            if result['success'] and (len(result.get('cranes', {})) > 0 or len(result.get('machines', {})) > 0):
                response_data = {
                    'cranes': result['cranes'],
                    'machines': result['machines'],
                    'is_real_data': True
                }
            else:
                print("ASRS Crane history scrape failed. Serving offline fallback mock data.")
                response_data = {
                    'cranes': MOCK_CRANES[shift],
                    'machines': MOCK_MACHINES[shift],
                    'is_real_data': False
                }
                
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps(response_data).encode('utf-8'))
        elif parsed_url.path == '/api/spare-inventory':
            try:
                inventory_data = get_spare_inventory_cached()
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps(inventory_data).encode('utf-8'))
            except Exception as e:
                print(f"Error proxying spare parts inventory: {e}")
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps({"error": str(e)}).encode('utf-8'))
        elif parsed_url.path == '/api/handover-data':
            try:
                data = get_handover_data()
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps(data).encode('utf-8'))
            except Exception as e:
                print(f"Error serving handover data: {e}")
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps({"error": str(e)}).encode('utf-8'))
        elif parsed_url.path == '/api/live-reload':
            query = parse_qs(parsed_url.query)
            try:
                since = float(query.get('since', [0])[0])
            except ValueError:
                since = 0.0
                
            watch_dir = os.path.dirname(os.path.abspath(__file__))
            start_time = time.time()
            changed = False
            latest_mtime = since
            
            # Long poll for up to 10 seconds to see if any frontend files changed
            while time.time() - start_time < 10:
                max_mtime = 0
                for root, dirs, files in os.walk(watch_dir):
                    dirs[:] = [d for d in dirs if not d.startswith('.')]
                    for file in files:
                        if file == 'handover_data.json':
                            continue
                        if file.endswith(('.html', '.js', '.css', '.json', '.xlsx')):
                            filepath = os.path.join(root, file)
                            try:
                                mtime = os.path.getmtime(filepath)
                                if mtime > max_mtime:
                                    max_mtime = mtime
                            except Exception:
                                pass
                
                if since > 0 and max_mtime > since:
                    changed = True
                    latest_mtime = max_mtime
                    break
                
                if since == 0:
                    latest_mtime = max_mtime
                    break
                    
                time.sleep(0.5)
                
            response_data = {
                'reload': changed,
                'timestamp': latest_mtime
            }
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps(response_data).encode('utf-8'))
        else:
            # Server regular static file
            super().do_GET()

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_POST(self):
        parsed_url = urlparse(self.path)
        if parsed_url.path == '/api/handover-data/update':
            try:
                content_length = int(self.headers.get('Content-Length', 0))
                post_data = self.rfile.read(content_length).decode('utf-8')
                params = json.loads(post_data)
                
                category = params.get('category')
                key = params.get('key')
                value = params.get('value')
                
                if not category or not key:
                    self.send_response(400)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.end_headers()
                    self.wfile.write(b'{"error": "Missing category or key"}')
                    return
                    
                updated_state = update_handover_data(category, key, value)
                
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps(updated_state).encode('utf-8'))
            except Exception as e:
                print(f"Error in do_POST /api/handover-data/update: {e}")
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps({"error": str(e)}).encode('utf-8'))
        elif parsed_url.path == '/api/sap/create-order':
            try:
                content_length = int(self.headers.get('Content-Length', 0))
                post_data = self.rfile.read(content_length).decode('utf-8')
                params = json.loads(post_data)
                
                shift = params.get('shift')
                hour = params.get('hour')
                machine_id = params.get('machine_id')
                description = params.get('description')
                
                if not shift or not hour or not machine_id or not description:
                    self.send_response(400)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.end_headers()
                    self.wfile.write(b'{"error": "Missing parameters"}')
                    return
                
                import random
                ot_number = f"OT-10{random.randint(10000, 99999)}"
                
                # 1. Update the SBS table cell
                cell_key = f"sbs_sap_{shift}_{hour}"
                update_handover_data("sbsData", cell_key, ot_number)
                
                # 2. Add to machine's active maintenance log
                maint_key = f"maintenance_data_{machine_id}"
                handover_data = get_handover_data()
                
                maint_val = handover_data.get("machineMaintenance", {}).get(maint_key)
                if not maint_val:
                    maint_val = {
                        "ots": [],
                        "avisos": [],
                        "spares": []
                    }
                
                maint_val["ots"].append({
                    "id": ot_number,
                    "desc": f"Generada desde Hora/Hora ({shift}): {description}"
                })
                
                # Copy notice code if it exists for this shift/hour
                notice_key = f"sbs_notice_{shift}_{hour}"
                notice_val = handover_data.get("sbsData", {}).get(notice_key, "-")
                if notice_val != "-":
                    if "avisos" not in maint_val:
                        maint_val["avisos"] = []
                    if not any(av.get("id") == notice_val for av in maint_val["avisos"]):
                        maint_val["avisos"].append({
                            "id": notice_val,
                            "desc": f"Aviso asociado de parada {hour}"
                        })
                
                update_handover_data("machineMaintenance", maint_key, maint_val)
                updated_state = get_handover_data()
                
                response_data = {
                    "ot_number": ot_number,
                    "machine_id": machine_id,
                    "updated_state": updated_state
                }
                
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps(response_data).encode('utf-8'))
            except Exception as e:
                print(f"Error in do_POST /api/sap/create-order: {e}")
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps({"error": str(e)}).encode('utf-8'))
        else:
            self.send_response(404)
            self.end_headers()

def check_py_changes():
    watch_dir = os.path.dirname(os.path.abspath(__file__))
    initial_mtimes = {}
    for root, dirs, files in os.walk(watch_dir):
        dirs[:] = [d for d in dirs if not d.startswith('.')]
        for file in files:
            if file.endswith('.py'):
                filepath = os.path.join(root, file)
                try:
                    initial_mtimes[filepath] = os.path.getmtime(filepath)
                except Exception:
                    pass
    while True:
        time.sleep(1)
        for filepath, initial_mtime in list(initial_mtimes.items()):
            try:
                current_mtime = os.path.getmtime(filepath)
                if current_mtime > initial_mtime:
                    print(f"\n[Live Reload] Detectado cambio en {os.path.basename(filepath)}. Reiniciando servidor...")
                    os.execv(sys.executable, [sys.executable] + sys.argv)
            except Exception:
                pass

if __name__ == '__main__':
    # Start the python code reload thread
    t = threading.Thread(target=check_py_changes, daemon=True)
    t.start()
    
    # Allow address reuse
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("", PORT), DashboardHandler) as httpd:
        print(f"ASRS Scraper Proxy Server running on http://localhost:{PORT} (Live Reload Activo)")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down server...")
