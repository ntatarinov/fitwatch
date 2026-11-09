// Питание: калории и БЖУ на 100 г, расчёт порции, итоги дня, ориентировочная цель.
// Значения ПРИБЛИЗИТЕЛЬНЫЕ (справочные таблицы), для учебного прототипа: перед использованием сверить с диетологом.
// Блюда казахской кухни особенно ориентировочные: состав зависит от рецепта.
(function (root) {
  "use strict";

  // f(id, название, ккал, белки, жиры, углеводы — на 100 г; порция по умолчанию в граммах; подпись порции)
  const f = (id, name, kcal, p, fat, c, g, label) => ({ id, name, kcal, p, f: fat, c, portion: { g, label: label || g + " г" } });
  const FOODS = [
    f("chicken_breast", "Куриная грудка варёная", 165, 31, 3.6, 0, 150),
    f("egg", "Яйцо куриное", 155, 13, 11, 1.1, 50, "1 шт (50 г)"),
    f("oatmeal", "Овсянка на воде", 71, 2.5, 1.5, 12, 250, "порция (250 г)"),
    f("buckwheat", "Гречка варёная", 110, 4, 1.1, 21, 150),
    f("rice", "Рис варёный", 130, 2.7, 0.3, 28, 150),
    f("pasta", "Макароны варёные", 150, 5, 0.9, 30, 180),
    f("potato", "Картофель варёный", 82, 2, 0.4, 17, 200),
    f("mashed", "Картофельное пюре", 95, 2, 3.5, 14, 200),
    f("bread", "Хлеб пшеничный", 250, 8, 3, 49, 30, "ломтик (30 г)"),
    f("cottage5", "Творог 5%", 121, 17, 5, 1.8, 150),
    f("kefir", "Кефир 1%", 40, 3, 1, 4, 250, "стакан (250 мл)"),
    f("milk", "Молоко 2,5%", 52, 2.8, 2.5, 4.7, 250, "стакан (250 мл)"),
    f("yogurt", "Йогурт натуральный", 60, 4, 3.2, 4.7, 200),
    f("cheese", "Сыр твёрдый", 360, 25, 28, 0, 30, "ломтик (30 г)"),
    f("beef", "Говядина варёная", 250, 25, 16, 0, 120),
    f("lamb", "Баранина варёная", 290, 25, 21, 0, 120),
    f("salmon", "Лосось запечённый", 200, 22, 12, 0, 150),
    f("cod", "Треска варёная", 82, 18, 0.7, 0, 150),
    f("banana", "Банан", 89, 1.1, 0.3, 22.8, 120, "1 шт (120 г)"),
    f("apple", "Яблоко", 52, 0.3, 0.2, 14, 180, "1 шт (180 г)"),
    f("orange", "Апельсин", 47, 0.9, 0.1, 12, 150, "1 шт (150 г)"),
    f("strawberry", "Клубника", 33, 0.7, 0.3, 7.7, 150),
    f("cucumber", "Огурец", 15, 0.7, 0.1, 3.6, 120, "1 шт (120 г)"),
    f("tomato", "Помидор", 18, 0.9, 0.2, 3.5, 120, "1 шт (120 г)"),
    f("broccoli", "Брокколи варёная", 35, 2.4, 0.4, 6.6, 150),
    f("carrot", "Морковь", 41, 0.9, 0.2, 10, 80, "1 шт (80 г)"),
    f("cabbage", "Капуста белокочанная", 25, 1.3, 0.1, 6, 150),
    f("salad", "Овощной салат с маслом", 70, 1.2, 5, 5.5, 200, "порция (200 г)"),
    f("sunflower_oil", "Масло подсолнечное", 884, 0, 100, 0, 10, "ложка (10 г)"),
    f("butter", "Масло сливочное", 717, 0.9, 81, 0.1, 10, "кусочек (10 г)"),
    f("sugar", "Сахар", 387, 0, 0, 100, 5, "ложка (5 г)"),
    f("honey", "Мёд", 304, 0.3, 0, 82, 20, "ложка (20 г)"),
    f("walnut", "Грецкие орехи", 654, 15, 65, 14, 30, "горсть (30 г)"),
    f("peanut", "Арахис", 567, 26, 49, 16, 30, "горсть (30 г)"),
    f("almond", "Миндаль", 579, 21, 50, 22, 30, "горсть (30 г)"),
    f("chocolate", "Шоколад молочный", 535, 7.7, 30, 59, 25, "долька (25 г)"),
    f("beans", "Фасоль варёная", 127, 8.7, 0.5, 23, 150),
    f("lentil", "Чечевица варёная", 116, 9, 0.4, 20, 150),
    f("avocado", "Авокадо", 160, 2, 14.7, 8.5, 100, "1/2 шт (100 г)"),
    f("plov", "Плов", 217, 7, 11, 22, 300, "порция (300 г)"),
    f("beshbarmak", "Бешбармак", 267, 13, 14, 22, 300, "порция (300 г)"),
    f("kuyrdak", "Куырдак", 220, 14, 16, 4, 250, "порция (250 г)"),
    f("manty", "Манты", 190, 9, 9, 18, 70, "1 шт (70 г)"),
    f("baursak", "Баурсак", 400, 7, 22, 44, 35, "1 шт (35 г)"),
    f("samsa", "Самса", 300, 9, 17, 28, 100, "1 шт (100 г)"),
    f("shorpa", "Шорпа", 53, 3.5, 3, 3, 300, "порция (300 г)"),
    f("kymyz", "Кымыз / шубат", 50, 2.5, 2.5, 4.5, 250, "стакан (250 мл)"),
    f("tea_sugar", "Чай с сахаром", 10, 0, 0, 2.5, 200, "чашка (200 мл)"),
    f("pizza", "Пицца", 266, 11, 10, 33, 220, "2 куска (220 г)"),
    f("cheeseburger", "Чизбургер", 295, 15, 14, 24, 150, "1 шт (150 г)"),
    f("hotdog", "Хот-дог", 290, 10, 17, 23, 100, "1 шт (100 г)"),
    f("ice_cream", "Мороженое", 200, 3.5, 11, 23, 100),
    f("soup", "Суп овощной / бульон", 40, 2, 1.5, 5, 300, "порция (300 г)"),
    // ---- молочные: жирность — отдельные позиции со своей пищевой ценностью
    f("cottage0", "Творог 0% (обезжиренный)", 71, 16.5, 0.2, 1.3, 150),
    f("cottage2", "Творог 2%", 103, 18, 2, 3.3, 150),
    f("cottage9", "Творог 9%", 159, 16.7, 9, 2, 150),
    f("cottage18", "Творог 18% (жирный)", 232, 14, 18, 2.8, 150),
    f("kefir0", "Кефир 0%", 30, 3, 0.1, 3.8, 250, "стакан (250 мл)"),
    f("kefir25", "Кефир 2,5%", 53, 2.9, 2.5, 4, 250, "стакан (250 мл)"),
    f("kefir32", "Кефир 3,2%", 59, 2.9, 3.2, 4, 250, "стакан (250 мл)"),
    f("milk05", "Молоко 0,5% (обезжиренное)", 35, 3, 0.5, 4.8, 250, "стакан (250 мл)"),
    f("milk15", "Молоко 1,5%", 44, 2.8, 1.5, 4.7, 250, "стакан (250 мл)"),
    f("milk32", "Молоко 3,2%", 59, 2.9, 3.2, 4.7, 250, "стакан (250 мл)"),
    f("milk_cond", "Молоко сгущённое с сахаром", 320, 7.2, 8.5, 56, 20, "ложка (20 г)"),
    f("ryazhenka", "Ряженка 2,5%", 54, 2.9, 2.5, 4.2, 250, "стакан (250 мл)"),
    f("ayran", "Айран", 38, 2, 1.5, 3.5, 250, "стакан (250 мл)"),
    f("yogurt_greek", "Йогурт греческий 2%", 73, 9.9, 2, 3.9, 150),
    f("yogurt_fruit", "Йогурт фруктовый", 95, 3.5, 2.5, 14, 125, "стаканчик (125 г)"),
    f("sour10", "Сметана 10%", 119, 3, 10, 2.9, 30, "ложка (30 г)"),
    f("sour15", "Сметана 15%", 158, 2.6, 15, 3, 30, "ложка (30 г)"),
    f("sour20", "Сметана 20%", 206, 2.8, 20, 3.2, 30, "ложка (30 г)"),
    f("cream10", "Сливки 10%", 118, 3, 10, 4, 50),
    f("cheese_mozz", "Сыр моцарелла", 280, 18, 22, 3, 30, "ломтик (30 г)"),
    f("cheese_sul", "Сыр сулугуни", 290, 20, 22, 0, 30, "ломтик (30 г)"),
    f("brynza", "Брынза", 260, 18, 20, 0.4, 30, "кусочек (30 г)"),
    f("cheese_proc", "Сыр плавленый", 270, 14, 22, 3, 20, "ломтик (20 г)"),
    f("cream_cheese", "Творожный сыр", 250, 6, 24, 4, 30, "ложка (30 г)"),
    // ---- мясо, рыба, яйца
    f("chicken_thigh", "Курица, бедро без кожи варёное", 205, 26, 11, 0, 150),
    f("turkey", "Индейка варёная (грудка)", 135, 29, 1.5, 0, 150),
    f("pork", "Свинина варёная (нежирная)", 240, 27, 14, 0, 120),
    f("beef_ground", "Фарш говяжий жареный", 250, 26, 16, 0, 120),
    f("horse", "Конина варёная", 175, 28, 7, 0, 120),
    f("liver", "Печень говяжья тушёная", 160, 24, 5, 3, 120),
    f("kazy", "Казы (конская колбаса)", 310, 17, 27, 0, 40, "ломтик (40 г)"),
    f("sausage", "Колбаса варёная (докторская)", 260, 13, 22, 1.5, 40, "2 ломтика (40 г)"),
    f("sausages", "Сосиски варёные", 270, 11, 24, 1.5, 50, "1 шт (50 г)"),
    f("ham", "Ветчина", 145, 18, 7.5, 1, 40, "2 ломтика (40 г)"),
    f("tuna_can", "Тунец консервированный в собственном соку", 116, 26, 1, 0, 100),
    f("mackerel", "Скумбрия запечённая", 260, 24, 18, 0, 150),
    f("herring", "Сельдь солёная", 217, 17.7, 15.6, 0, 100),
    f("pollock", "Минтай варёный", 90, 19, 1, 0, 150),
    f("shrimp", "Креветки варёные", 99, 24, 0.3, 0.2, 100),
    f("egg_white", "Яичный белок", 52, 11, 0.2, 0.7, 33, "1 шт (33 г)"),
    f("omelet", "Омлет", 154, 10, 11.5, 1.5, 150),
    f("fried_egg", "Яичница", 196, 13.6, 14.8, 0.8, 100, "2 яйца (100 г)"),
    // ---- крупы, хлеб, выпечка
    f("oat_flakes", "Овсяные хлопья сухие", 366, 12.3, 6.1, 62, 40, "порция (40 г)"),
    f("oat_milk", "Овсянка на молоке", 102, 3.2, 4.1, 14, 250, "порция (250 г)"),
    f("millet", "Пшённая каша на воде", 90, 3, 0.7, 17, 200),
    f("bulgur", "Булгур варёный", 83, 3, 0.2, 19, 150),
    f("couscous", "Кускус варёный", 112, 3.8, 0.2, 23, 150),
    f("semolina", "Манная каша на молоке", 98, 3, 3.2, 15, 200),
    f("rice_brown", "Рис бурый варёный", 112, 2.3, 0.8, 23, 150),
    f("cornflakes", "Кукурузные хлопья", 360, 7, 0.4, 84, 30, "порция (30 г)"),
    f("granola", "Гранола", 450, 10, 20, 60, 40, "порция (40 г)"),
    f("bread_rye", "Хлеб ржаной", 210, 6.6, 1.2, 42, 30, "ломтик (30 г)"),
    f("baton", "Батон", 262, 7.5, 2.9, 51, 30, "ломтик (30 г)"),
    f("lavash", "Лаваш", 275, 9, 1.2, 56, 60, "1 лист (60 г)"),
    f("nan", "Лепёшка (нан)", 270, 8, 1, 55, 100, "1 шт (100 г)"),
    f("pancakes", "Блины", 233, 6.1, 12.3, 26, 80, "2 блина (80 г)"),
    f("syrniki", "Сырники", 220, 15, 10, 17, 100, "2 шт (100 г)"),
    f("bun", "Булочка сдобная", 300, 8, 6, 52, 60, "1 шт (60 г)"),
    f("croissant", "Круассан", 406, 8.2, 21, 46, 60, "1 шт (60 г)"),
    f("fries", "Картофель фри", 312, 3.4, 15, 41, 100, "порция (100 г)"),
    f("potato_fried", "Картофель жареный", 190, 2.8, 9.5, 23, 200),
    // ---- овощи и зелень
    f("pepper", "Перец болгарский", 27, 1.3, 0.1, 5.3, 150, "1 шт (150 г)"),
    f("onion", "Лук репчатый", 41, 1.4, 0.2, 9.1, 80, "1 шт (80 г)"),
    f("zucchini", "Кабачок", 24, 0.6, 0.3, 4.6, 200),
    f("eggplant", "Баклажан", 24, 1.2, 0.1, 4.5, 200),
    f("beet", "Свёкла варёная", 49, 1.8, 0.1, 9.9, 100),
    f("pumpkin", "Тыква", 28, 1.3, 0.3, 4.4, 150),
    f("cauliflower", "Цветная капуста варёная", 30, 2.5, 0.3, 4.2, 150),
    f("spinach", "Шпинат", 23, 2.9, 0.4, 2, 50),
    f("greens", "Зелень (укроп, петрушка)", 38, 2.8, 0.5, 6, 20, "пучок (20 г)"),
    f("mushrooms", "Шампиньоны", 25, 3.1, 0.3, 3.3, 100),
    f("corn_can", "Кукуруза консервированная", 119, 4.1, 0.9, 22.7, 100),
    f("peas_can", "Горошек зелёный консервированный", 45, 3.1, 0.2, 6.5, 80),
    f("sauerkraut", "Квашеная капуста", 19, 1.8, 0.1, 2.2, 100),
    // ---- фрукты, ягоды, орехи, сухофрукты
    f("pear", "Груша", 42, 0.4, 0.3, 10.9, 170, "1 шт (170 г)"),
    f("grapes", "Виноград", 69, 0.6, 0.2, 18, 150),
    f("peach", "Персик", 39, 0.9, 0.1, 9.5, 150, "1 шт (150 г)"),
    f("watermelon", "Арбуз", 30, 0.6, 0.2, 7.6, 300),
    f("melon", "Дыня", 34, 0.8, 0.2, 8.2, 200),
    f("kiwi", "Киви", 61, 1.1, 0.5, 14.7, 80, "1 шт (80 г)"),
    f("tangerine", "Мандарин", 38, 0.8, 0.2, 9.3, 80, "1 шт (80 г)"),
    f("pineapple", "Ананас", 50, 0.5, 0.1, 13, 150),
    f("plum", "Слива", 46, 0.7, 0.3, 11.4, 60, "1 шт (60 г)"),
    f("apricot", "Абрикос", 48, 1.4, 0.4, 11, 40, "1 шт (40 г)"),
    f("blueberry", "Черника", 57, 0.7, 0.3, 14, 100),
    f("raspberry", "Малина", 52, 1.2, 0.7, 12, 100),
    f("cherry", "Черешня", 50, 1, 0.3, 12, 100),
    f("dried_apricot", "Курага", 240, 5.2, 0.3, 55, 30, "горсть (30 г)"),
    f("raisin", "Изюм", 299, 3.1, 0.5, 79, 30, "горсть (30 г)"),
    f("dates", "Финики", 280, 2.5, 0.5, 69, 30, "3 шт (30 г)"),
    f("prunes", "Чернослив", 240, 2.2, 0.4, 57, 30, "4 шт (30 г)"),
    f("sunflower_seeds", "Семечки подсолнечника", 578, 21, 51, 20, 30, "горсть (30 г)"),
    f("pumpkin_seeds", "Тыквенные семечки", 559, 30, 49, 11, 30, "горсть (30 г)"),
    f("cashew", "Кешью", 553, 18, 44, 30, 30, "горсть (30 г)"),
    f("hazelnut", "Фундук", 628, 15, 61, 17, 30, "горсть (30 г)"),
    // ---- готовые блюда
    f("lagman", "Лагман", 118, 5.7, 3.9, 15, 400, "порция (400 г)"),
    f("borsch", "Борщ", 52, 2.5, 2.5, 5, 300, "порция (300 г)"),
    f("shchi", "Щи", 37, 1.8, 2, 3, 300, "порция (300 г)"),
    f("olivier", "Салат Оливье", 190, 6.5, 14, 8, 150, "порция (150 г)"),
    f("greek_salad", "Греческий салат", 100, 3, 8, 4, 200, "порция (200 г)"),
    f("cutlet_chicken", "Котлета куриная", 190, 15, 10, 8, 90, "1 шт (90 г)"),
    f("cutlet_meat", "Котлета мясная жареная", 245, 15, 17, 8, 90, "1 шт (90 г)"),
    f("golubtsy", "Голубцы", 100, 6, 5, 8, 200, "2 шт (200 г)"),
    f("dumplings", "Пельмени варёные", 275, 12, 12, 29, 200, "порция (200 г)"),
    f("vareniki", "Вареники с картофелем", 190, 4, 4, 33, 200, "порция (200 г)"),
    f("shawarma", "Шаурма с курицей", 220, 11, 10, 22, 300, "1 шт (300 г)"),
    f("sandwich_cheese", "Бутерброд с сыром", 295, 12, 15, 28, 80, "1 шт (80 г)"),
    f("sandwich_sausage", "Бутерброд с колбасой", 258, 9, 14, 24, 80, "1 шт (80 г)"),
    f("sushi", "Роллы / суши", 149, 5, 1, 30, 150, "6 шт (150 г)"),
    f("hummus", "Хумус", 178, 8, 10, 14, 50, "порция (50 г)"),
    // ---- сладкое
    f("cookies", "Печенье сдобное", 461, 7, 17, 70, 30, "2 шт (30 г)"),
    f("biscuit_oat", "Печенье овсяное", 437, 6.5, 14, 71, 30, "2 шт (30 г)"),
    f("cake", "Торт", 405, 4.5, 23, 45, 100, "кусок (100 г)"),
    f("waffles", "Вафли", 440, 5, 20, 62, 30, "2 шт (30 г)"),
    f("zefir", "Зефир", 304, 0.8, 0, 78, 30, "1 шт (30 г)"),
    f("candy", "Конфеты шоколадные", 520, 4, 30, 62, 20, "2 шт (20 г)"),
    f("chocolate_dark", "Шоколад горький", 540, 6, 35, 48, 25, "долька (25 г)"),
    f("jam", "Варенье", 270, 0.3, 0, 70, 20, "ложка (20 г)"),
    f("halva", "Халва", 520, 12, 30, 50, 30, "кусочек (30 г)"),
    // ---- масла и соусы
    f("olive_oil", "Масло оливковое", 884, 0, 100, 0, 10, "ложка (10 г)"),
    f("mayo", "Майонез", 625, 0.5, 67, 3, 15, "ложка (15 г)"),
    f("ketchup", "Кетчуп", 93, 1.8, 0.1, 22, 20, "ложка (20 г)"),
    // ---- напитки (на 100 мл)
    f("water", "Вода питьевая", 0, 0, 0, 0, 250, "стакан (250 мл)"),
    f("water_min", "Вода минеральная", 0, 0, 0, 0, 250, "стакан (250 мл)"),
    f("tea_black", "Чай чёрный без сахара", 1, 0, 0, 0.3, 200, "чашка (200 мл)"),
    f("tea_green", "Чай зелёный без сахара", 1, 0, 0, 0.2, 200, "чашка (200 мл)"),
    f("tea_milk", "Чай с молоком без сахара", 20, 0.8, 0.9, 2.2, 200, "чашка (200 мл)"),
    f("coffee_black", "Кофе чёрный без сахара", 2, 0.1, 0, 0.3, 150, "чашка (150 мл)"),
    f("coffee_sugar", "Кофе чёрный с сахаром", 20, 0.1, 0, 5, 150, "чашка (150 мл)"),
    f("coffee_milk", "Кофе с молоком без сахара", 18, 0.9, 0.9, 1.5, 200, "чашка (200 мл)"),
    f("latte", "Латте", 54, 2.8, 2.7, 4.5, 300, "стакан (300 мл)"),
    f("cappuccino", "Капучино", 40, 2.1, 2, 3.5, 200, "чашка (200 мл)"),
    f("cocoa_milk", "Какао на молоке", 80, 3.2, 3.4, 9, 200, "чашка (200 мл)"),
    f("juice_orange", "Сок апельсиновый", 45, 0.7, 0.2, 10.4, 200, "стакан (200 мл)"),
    f("juice_apple", "Сок яблочный", 46, 0.1, 0.1, 11.3, 200, "стакан (200 мл)"),
    f("juice_tomato", "Сок томатный", 18, 0.8, 0.1, 3.5, 200, "стакан (200 мл)"),
    f("juice_multi", "Сок мультифрукт", 48, 0.4, 0.1, 11.5, 200, "стакан (200 мл)"),
    f("cola", "Кола (газировка)", 42, 0, 0, 10.6, 330, "банка (330 мл)"),
    f("lemonade", "Лимонад (сладкая газировка)", 40, 0, 0, 10, 330, "бутылка (330 мл)"),
    f("cola_zero", "Газировка без сахара", 1, 0, 0, 0, 330, "банка (330 мл)"),
    f("energy", "Энергетический напиток", 45, 0, 0, 11, 250, "банка (250 мл)"),
    f("isotonic", "Изотонический спортивный напиток", 25, 0, 0, 6, 500, "бутылка (500 мл)"),
    f("compote", "Компот", 50, 0.2, 0, 12.5, 200, "стакан (200 мл)"),
    f("kissel", "Кисель", 53, 0.1, 0, 13, 200, "стакан (200 мл)"),
    f("kvass", "Квас", 27, 0.2, 0, 5.2, 250, "стакан (250 мл)"),
  ];

  // Категории для поиска; у продукта своя категория, а напитки отмечены отдельно (в «Напитки» входят и молочные напитки).
  const CATEGORIES = [
    { id: "dairy", label: "Молочные" }, { id: "meat", label: "Мясо, рыба, яйца" }, { id: "grain", label: "Крупы, хлеб, выпечка" },
    { id: "veg", label: "Овощи" }, { id: "fruit", label: "Фрукты, ягоды, орехи" }, { id: "dish", label: "Готовые блюда" },
    { id: "sweet", label: "Сладкое" }, { id: "other", label: "Масла и соусы" }, { id: "drink", label: "Напитки" },
  ];
  const CAT_OF = {
    dairy: "cottage5 kefir milk yogurt cheese cottage0 cottage2 cottage9 cottage18 kefir0 kefir25 kefir32 milk05 milk15 milk32 milk_cond ryazhenka ayran yogurt_greek yogurt_fruit sour10 sour15 sour20 cream10 cheese_mozz cheese_sul brynza cheese_proc cream_cheese kymyz",
    meat: "chicken_breast egg beef lamb salmon cod chicken_thigh turkey pork beef_ground horse liver kazy sausage sausages ham tuna_can mackerel herring pollock shrimp egg_white omelet fried_egg",
    grain: "oatmeal buckwheat rice pasta bread beans lentil baursak oat_flakes oat_milk millet bulgur couscous semolina rice_brown cornflakes granola bread_rye baton lavash nan pancakes syrniki bun croissant fries potato_fried",
    veg: "potato mashed cucumber tomato broccoli carrot cabbage salad pepper onion zucchini eggplant beet pumpkin cauliflower spinach greens mushrooms corn_can peas_can sauerkraut",
    fruit: "banana apple orange strawberry walnut peanut almond avocado pear grapes peach watermelon melon kiwi tangerine pineapple plum apricot blueberry raspberry cherry dried_apricot raisin dates prunes sunflower_seeds pumpkin_seeds cashew hazelnut",
    dish: "plov beshbarmak kuyrdak manty samsa shorpa soup pizza cheeseburger hotdog lagman borsch shchi olivier greek_salad cutlet_chicken cutlet_meat golubtsy dumplings vareniki shawarma sandwich_cheese sandwich_sausage sushi hummus",
    sweet: "sugar honey chocolate ice_cream cookies biscuit_oat cake waffles zefir candy chocolate_dark jam halva",
    other: "sunflower_oil butter olive_oil mayo ketchup",
    drink: "water water_min tea_sugar tea_black tea_green tea_milk coffee_black coffee_sugar coffee_milk latte cappuccino cocoa_milk juice_orange juice_apple juice_tomato juice_multi cola lemonade cola_zero energy isotonic compote kissel kvass kymyz",
  };
  const DRINKS = new Set(CAT_OF.drink.split(" ").concat("milk kefir kefir0 kefir25 kefir32 milk05 milk15 milk32 ryazhenka ayran".split(" ")));
  Object.keys(CAT_OF).forEach(cat => CAT_OF[cat].split(" ").forEach(id => {
    const x = FOODS.find(v => v.id === id);
    if (!x) throw new Error("категория для неизвестного продукта: " + id);
    x.cat = cat === "drink" ? (x.cat || "drink") : cat;
  }));
  FOODS.forEach(x => { x.drink = DRINKS.has(x.id); if (!x.cat) x.cat = "other"; });

  // Ответ модели распознавания (ключ класса) → продукт из таблицы и масса порции. Остальное — только калории.
  const PHOTO_MAP = {
    "banana": { id: "banana", g: 120 }, "granny smith": { id: "apple", g: 180 }, "orange": { id: "orange", g: 150 },
    "strawberry": { id: "strawberry", g: 150 }, "broccoli": { id: "broccoli", g: 150 }, "cucumber": { id: "cucumber", g: 120 },
    "head cabbage": { id: "cabbage", g: 150 }, "pizza": { id: "pizza", g: 220 }, "cheeseburger": { id: "cheeseburger", g: 150 },
    "hotdog": { id: "hotdog", g: 100 }, "mashed potato": { id: "mashed", g: 200 }, "ice cream": { id: "ice_cream", g: 100 },
    "consomme": { id: "soup", g: 300 },
  };

  const byId = id => FOODS.find(x => x.id === id) || null;
  const norm = s => String(s).toLowerCase().replace(/ё/g, "е");
  // Поиск: слова запроса могут стоять в любом порядке («2% творог»), запятая и точка в числах равны, ё и е тоже. cat: категория или «drink» для напитков.
  const key = v => norm(v).replace(/\./g, ",").replace(/\s+/g, " ").trim();
  function search(q, cat) {
    const toks = key(q || "").split(" ").filter(Boolean);
    let list = FOODS;
    if (cat && cat !== "all") list = list.filter(x => (cat === "drink" ? x.drink : x.cat === cat));
    if (!toks.length) return list.slice();
    // слово запроса — начало слова в названии («кола» не находит «шоколад»)
    const hit = list.filter(x => { const w = key(x.name).split(/[ ()/-]+/); return toks.every(t => w.some(v => v.startsWith(t))); });
    // «творог» → все варианты одной группой по возрастанию жирности: 0%, 2%, 5%, 9%, 18%
    const first = x => key(x.name).split(/[ ()/-]+/)[0], pct = x => { const m = /(\d+(?:,\d+)?)\s*%/.exec(key(x.name)); return m ? parseFloat(m[1].replace(",", ".")) : 1e9; };
    const groups = []; hit.forEach(x => { if (!groups.includes(first(x))) groups.push(first(x)); });
    const starts = x => (key(x.name).startsWith(toks[0]) ? 0 : 1);
    return hit.map((x, i) => ({ x, i })).sort((u, v) => starts(u.x) - starts(v.x) || groups.indexOf(first(u.x)) - groups.indexOf(first(v.x)) || pct(u.x) - pct(v.x) || u.i - v.i).map(o => o.x);
  }
  const exact = q => { const k = key(q || ""); return k ? FOODS.find(x => key(x.name) === k) || null : null; };
  const r1 = v => Math.round(v * 10) / 10;

  // Порция: граммы от 1 до 3000. Возвращает null при неверной массе.
  function calc(food, grams) {
    const g = Number(grams);
    if (!food || !(g >= 1 && g <= 3000)) return null;
    const k = g / 100;
    return { grams: Math.round(g), kcal: Math.round(food.kcal * k), p: r1(food.p * k), f: r1(food.f * k), c: r1(food.c * k) };
  }

  // Итоги по записям дня. Запись без БЖУ (старая или «своё» без БЖУ) считается только в калориях.
  function sum(entries) {
    const t = { kcal: 0, p: 0, f: 0, c: 0, withoutMacros: 0 };
    (entries || []).forEach(e => {
      t.kcal += e.kcal || 0;
      if (e.p == null) { t.withoutMacros++; return; }
      t.p += e.p; t.f += e.f; t.c += e.c;
    });
    return { kcal: Math.round(t.kcal), p: r1(t.p), f: r1(t.f), c: r1(t.c), withoutMacros: t.withoutMacros };
  }

  // Ориентир на день по формуле Миффлина — Сан Жеора. Это не диета и не медицинская рекомендация.
  function targets(me) {
    if (!me || !me.weight || !me.height || !me.age || !me.sex) return null;
    const w = Number(me.weight), h = Number(me.height), a = Number(me.age);
    if (!(w >= 30 && w <= 300 && h >= 120 && h <= 230 && a >= 14 && a <= 90)) return null;
    const bmr = 10 * w + 6.25 * h - 5 * a + (me.sex === "m" ? 5 : -161);
    const d = Number(me.days) || 0;
    const act = d <= 1 ? 1.2 : d <= 3 ? 1.375 : d <= 5 ? 1.55 : 1.725;
    let kcal = bmr * act;
    if (me.goal === "lose") kcal *= 0.85; else if (me.goal === "muscle") kcal *= 1.10;
    kcal = Math.max(me.sex === "m" ? 1500 : 1200, kcal);
    const pk = { lose: 1.8, muscle: 1.8, strength: 1.6, endurance: 1.4, health: 1.2, flex: 1.2 }[me.goal] || 1.2;
    const p = Math.round(w * pk), fat = Math.round(kcal * 0.25 / 9);
    const c = Math.max(0, Math.round((kcal - p * 4 - fat * 9) / 4));
    return { kcal: Math.round(kcal / 10) * 10, p, f: fat, c, bmr: Math.round(bmr) };
  }

  // Индекс массы тела: вес (кг) / рост (м) в квадрате. Категории ВОЗ только для взрослых (с 18 лет): у подростков они считаются по перцентилям.
  const BMI_CATS = [{ id: "under", label: "Недостаточная масса", max: 18.5 }, { id: "normal", label: "Норма", max: 25 }, { id: "over", label: "Избыточная масса", max: 30 }, { id: "obese", label: "Ожирение", max: Infinity }];
  function bmi(me) {
    if (!me) return null;
    const w = Number(me.weight), h = Number(me.height);
    if (!(w >= 30 && w <= 300 && h >= 120 && h <= 230)) return null;
    const value = Math.round(w / Math.pow(h / 100, 2) * 10) / 10, adult = !(Number(me.age) < 18);
    const cat = BMI_CATS.find(c => value < c.max);
    return { value, adult, cat: adult ? cat.id : null, label: adult ? cat.label : null };
  }
  // Чего не хватает для расчёта ИМТ и нормы: список слов для сообщения человеку. Границы те же, что в анкете.
  function missing(me, need) {
    const m = me || {}, out = [];
    const bad = (v, a, b) => !(Number(v) >= a && Number(v) <= b);
    if (!need || need.includes("sex")) if (m.sex !== "m" && m.sex !== "f") out.push("пол");
    if (!need || need.includes("age")) if (bad(m.age, 14, 90)) out.push("возраст");
    if (!need || need.includes("height")) if (bad(m.height, 120, 230)) out.push("рост");
    if (!need || need.includes("weight")) if (bad(m.weight, 30, 300)) out.push("вес");
    return out;
  }
  // Заголовок нормы по цели из анкеты: похудение, набор массы, иначе поддержание веса (так считает targets).
  const normFor = goal => (goal === "lose" ? "для похудения" : goal === "muscle" ? "для набора массы" : "для поддержания веса");

  const api = { FOODS, CATEGORIES, PHOTO_MAP, byId, search, exact, calc, sum, targets, bmi, BMI_CATS, missing, normFor };
  root.Nutrition = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
