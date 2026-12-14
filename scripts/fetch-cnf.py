"""Downloads Health Canada's Canadian Nutrient File (CNF 2015) and writes the parts Mise uses
to data/cnf/: foods.csv, nutrients.csv (per 100 g) and measures.csv (grams per household measure).
Run by .github/workflows/nutrition-data.yml; the source is public data under the Open Government Licence – Canada."""
import csv, io, os, sys, urllib.request, zipfile

URL = 'https://www.canada.ca/content/dam/hc-sc/migration/hc-sc/fn-an/alt_formats/zip/nutrition/fiche-nutri-data/cnf-fcen-csv.zip'
# CNF nutrient ids: energy kcal, protein, fat, carbohydrate, sugars, fibre, sodium, saturated fat.
WANT = {'208': 'kcal', '203': 'protein', '204': 'fat', '205': 'carb', '269': 'sugar', '291': 'fibre', '307': 'sodium', '606': 'satfat'}

req = urllib.request.Request(URL, headers={'User-Agent': 'Mozilla/5.0 (Mise recipe app data build)'})
raw = urllib.request.urlopen(req, timeout=120).read()
z = zipfile.ZipFile(io.BytesIO(raw))
names = {os.path.basename(n).upper(): n for n in z.namelist()}
print('files:', sorted(names))

def rows(name):
    data = z.read(names[name]).decode('latin-1')
    return list(csv.DictReader(io.StringIO(data)))

out = 'data/cnf'
os.makedirs(out, exist_ok=True)

nn = rows('NUTRIENT NAME.CSV')
print('nutrients used:', [(r['NutrientID'], r.get('NutrientName'), r.get('NutrientUnit')) for r in nn if r['NutrientID'] in WANT])

foods = rows('FOOD NAME.CSV')
with open(f'{out}/foods.csv', 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['id', 'group', 'name'])
    for r in foods:
        w.writerow([r['FoodID'], r['FoodGroupID'], r['FoodDescription']])

per = {}
for r in rows('NUTRIENT AMOUNT.CSV'):
    k = WANT.get(r['NutrientID'])
    if k:
        per.setdefault(r['FoodID'], {})[k] = r['NutrientValue']
with open(f'{out}/nutrients.csv', 'w', newline='') as f:
    w = csv.writer(f)
    cols = list(WANT.values())
    w.writerow(['id', *cols])
    for fid, v in sorted(per.items(), key=lambda x: int(x[0])):
        w.writerow([fid, *[v.get(c, '') for c in cols]])

measure = {r['MeasureID']: r['MeasureDescription'] for r in rows('MEASURE NAME.CSV')}
with open(f'{out}/measures.csv', 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['id', 'measure', 'grams'])
    for r in rows('CONVERSION FACTOR.CSV'):
        m = measure.get(r['MeasureID'])
        if not m:
            continue
        w.writerow([r['FoodID'], m, round(float(r['ConversionFactorValue']) * 100, 2)])

print(len(foods), 'foods,', len(per), 'with nutrients')
