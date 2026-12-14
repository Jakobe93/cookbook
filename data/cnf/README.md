# Canadian Nutrient File

The nutrition estimates come from Health Canada's Canadian Nutrient File (CNF), 2015,
used under the Open Government Licence – Canada.

- `foods.csv`: every CNF food (id, food group, English name).
- `nutrients.csv`: per 100 g: calories, protein, fat, carbohydrate, sugars, fibre (g), sodium (mg), saturated fat (g).
- `measures.csv`: grams for each household measure CNF lists for a food ("250ml", "1 medium").

These were extracted from the CNF 2015 tables as packaged in the CAnutrients R package
(github.com/yihanwu/CAnutrients, "downloaded as-is from Health Canada"), because canada.ca
can't be reached from the build machines. `data/nutrition-rules.txt` maps recipe ingredients to these foods.
