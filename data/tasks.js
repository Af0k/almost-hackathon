export const TASKS = [
  {
    "id": "sum-list",
    "bugHint": "цикл range(len(xs) - 1) не доходить до останнього елемента: «- 1» зайве.",
    "bugKind": "помилка на одиницю",
    "title": "Сума списку",
    "description": "Функція total має повертати суму всіх чисел списку, але остання цифра губиться. Знайди помилку в циклі.",
    "fnName": "total",
    "buggy": "def total(xs):\n    s = 0\n    for i in range(len(xs) - 1):\n        s += xs[i]\n    return s\n",
    "solution": "def total(xs):\n    s = 0\n    for i in range(len(xs)):\n        s += xs[i]\n    return s\n",
    "tests": [
      {
        "args": "([1, 2, 3],)",
        "expected": "6"
      },
      {
        "args": "([],)",
        "expected": "0"
      },
      {
        "args": "([5],)",
        "expected": "5"
      }
    ],
    "level": 1
  },
  {
    "id": "is-adult",
    "bugHint": "«> 18» не пропускає рівно 18 років, потрібне «>=».",
    "bugKind": "межа в порівнянні",
    "title": "Повнолітній",
    "description": "Функція is_adult має повертати True, якщо вік 18 років або більше. Зараз 18-річні не проходять.",
    "fnName": "is_adult",
    "buggy": "def is_adult(age):\n    return age > 18\n",
    "solution": "def is_adult(age):\n    return age >= 18\n",
    "tests": [
      {
        "args": "(18,)",
        "expected": "True"
      },
      {
        "args": "(17,)",
        "expected": "False"
      },
      {
        "args": "(30,)",
        "expected": "True"
      }
    ],
    "level": 1
  },
  {
    "id": "last-item",
    "bugHint": "індекс len(xs) уже за межами списку, останній елемент має індекс len(xs) - 1.",
    "bugKind": "індекс за межами списку",
    "title": "Останній елемент",
    "description": "Функція last має повертати останній елемент списку, але падає з помилкою індексу.",
    "fnName": "last",
    "buggy": "def last(xs):\n    return xs[len(xs)]\n",
    "solution": "def last(xs):\n    return xs[len(xs) - 1]\n",
    "tests": [
      {
        "args": "([1, 2, 3],)",
        "expected": "3"
      },
      {
        "args": "([7],)",
        "expected": "7"
      },
      {
        "args": "(['a', 'b'],)",
        "expected": "'b'"
      }
    ],
    "level": 1
  },
  {
    "id": "count-to-n",
    "bugHint": "range(1, n) зупиняється перед n, верхня межа має бути n + 1.",
    "bugKind": "помилка на одиницю",
    "title": "Числа від 1 до n",
    "description": "Функція numbers має повертати список 1, 2, ..., n. Зараз n у списку немає, а 1 є.",
    "fnName": "numbers",
    "buggy": "def numbers(n):\n    return list(range(1, n))\n",
    "solution": "def numbers(n):\n    return list(range(1, n + 1))\n",
    "tests": [
      {
        "args": "(3,)",
        "expected": "[1, 2, 3]"
      },
      {
        "args": "(1,)",
        "expected": "[1]"
      },
      {
        "args": "(0,)",
        "expected": "[]"
      }
    ],
    "level": 1
  },
  {
    "id": "is-even",
    "bugHint": "у парного числа остача від ділення на 2 дорівнює 0, а не 1.",
    "bugKind": "хибна умова",
    "title": "Парне число",
    "description": "Функція is_even має повертати True для парних чисел. Зараз відповіді навпаки.",
    "fnName": "is_even",
    "buggy": "def is_even(n):\n    return n % 2 == 1\n",
    "solution": "def is_even(n):\n    return n % 2 == 0\n",
    "tests": [
      {
        "args": "(4,)",
        "expected": "True"
      },
      {
        "args": "(7,)",
        "expected": "False"
      },
      {
        "args": "(0,)",
        "expected": "True"
      }
    ],
    "level": 1
  },
  {
    "id": "average-two",
    "bugHint": "ділення виконується раніше за додавання, візьми a + b у дужки.",
    "bugKind": "пріоритет операцій",
    "title": "Середнє двох",
    "description": "Функція avg має повертати середнє арифметичне двох чисел, але результат неправильний.",
    "fnName": "avg",
    "buggy": "def avg(a, b):\n    return a + b / 2\n",
    "solution": "def avg(a, b):\n    return (a + b) / 2\n",
    "tests": [
      {
        "args": "(2, 4)",
        "expected": "3.0"
      },
      {
        "args": "(0, 0)",
        "expected": "0.0"
      },
      {
        "args": "(3, 4)",
        "expected": "3.5"
      }
    ],
    "level": 1
  },
  {
    "id": "discount",
    "bugHint": "price * 0.1 це сама знижка, а ціна після знижки 10% це price * 0.9.",
    "bugKind": "хибна формула",
    "title": "Знижка 10%",
    "description": "Функція discount має повертати ціну після знижки 10%. Зараз повертається сама знижка.",
    "fnName": "discount",
    "buggy": "def discount(price):\n    return price * 0.1\n",
    "solution": "def discount(price):\n    return price * 0.9\n",
    "tests": [
      {
        "args": "(100,)",
        "expected": "90.0"
      },
      {
        "args": "(0,)",
        "expected": "0.0"
      },
      {
        "args": "(50,)",
        "expected": "45.0"
      }
    ],
    "level": 1
  },
  {
    "id": "count-vowels",
    "bugHint": "«count = 1» щоразу ставить лічильник в 1, а треба додавати: «count += 1».",
    "bugKind": "присвоєння замість додавання",
    "title": "Голосні",
    "description": "Функція vowels має рахувати, скільки в рядку англійських голосних a, e, i, o, u. Лічильник працює неправильно.",
    "fnName": "vowels",
    "buggy": "def vowels(s):\n    count = 0\n    for ch in s:\n        if ch in \"aeiou\":\n            count = 1\n    return count\n",
    "solution": "def vowels(s):\n    count = 0\n    for ch in s:\n        if ch in \"aeiou\":\n            count += 1\n    return count\n",
    "tests": [
      {
        "args": "('banana',)",
        "expected": "3"
      },
      {
        "args": "('',)",
        "expected": "0"
      },
      {
        "args": "('xyz',)",
        "expected": "0"
      }
    ],
    "level": 2
  },
  {
    "id": "reverse-str",
    "bugHint": "кожна літера дописується в кінець, тож порядок не змінюється. Став ch перед result.",
    "bugKind": "порядок доданків",
    "title": "Рядок навпаки",
    "description": "Функція reverse має повертати рядок у зворотному порядку, але повертає його без змін.",
    "fnName": "reverse",
    "buggy": "def reverse(s):\n    result = \"\"\n    for ch in s:\n        result = result + ch\n    return result\n",
    "solution": "def reverse(s):\n    result = \"\"\n    for ch in s:\n        result = ch + result\n    return result\n",
    "tests": [
      {
        "args": "('abc',)",
        "expected": "'cba'"
      },
      {
        "args": "('',)",
        "expected": "''"
      },
      {
        "args": "('a',)",
        "expected": "'a'"
      }
    ],
    "level": 2
  },
  {
    "id": "count-positive",
    "bugHint": "«>= 0» рахує й нулі, а треба строго більші: «> 0».",
    "bugKind": "межа в порівнянні",
    "title": "Додатні числа",
    "description": "Функція positives має рахувати, скільки в списку чисел строго більших за нуль. Нулі рахуються зайвими.",
    "fnName": "positives",
    "buggy": "def positives(xs):\n    n = 0\n    for x in xs:\n        if x >= 0:\n            n += 1\n    return n\n",
    "solution": "def positives(xs):\n    n = 0\n    for x in xs:\n        if x > 0:\n            n += 1\n    return n\n",
    "tests": [
      {
        "args": "([1, -2, 3],)",
        "expected": "2"
      },
      {
        "args": "([],)",
        "expected": "0"
      },
      {
        "args": "([0],)",
        "expected": "0"
      }
    ],
    "level": 2
  },
  {
    "id": "word-freq",
    "bugHint": "«d[w] = 1» перезаписує лічильник, а треба збільшувати: «d[w] += 1».",
    "bugKind": "присвоєння замість додавання",
    "title": "Частота слів",
    "description": "Функція freq має повертати словник «слово: скільки разів зустрілося». Зараз кожне слово має лічильник 1.",
    "fnName": "freq",
    "buggy": "def freq(words):\n    d = {}\n    for w in words:\n        if w in d:\n            d[w] = 1\n        else:\n            d[w] = 1\n    return d\n",
    "solution": "def freq(words):\n    d = {}\n    for w in words:\n        if w in d:\n            d[w] += 1\n        else:\n            d[w] = 1\n    return d\n",
    "tests": [
      {
        "args": "(['a', 'b', 'a'],)",
        "expected": "{'a': 2, 'b': 1}"
      },
      {
        "args": "([],)",
        "expected": "{}"
      },
      {
        "args": "(['x'],)",
        "expected": "{'x': 1}"
      }
    ],
    "level": 2
  },
  {
    "id": "biggest",
    "bugHint": "початкове m = 0 більше за будь-яке від'ємне число. Почни з першого елемента: m = xs[0].",
    "bugKind": "хибне початкове значення",
    "title": "Найбільше число",
    "description": "Функція biggest має повертати найбільше число непорожнього списку. З від'ємними числами відповідь хибна.",
    "fnName": "biggest",
    "buggy": "def biggest(xs):\n    m = 0\n    for x in xs:\n        if x > m:\n            m = x\n    return m\n",
    "solution": "def biggest(xs):\n    m = xs[0]\n    for x in xs:\n        if x > m:\n            m = x\n    return m\n",
    "tests": [
      {
        "args": "([1, 5, 3],)",
        "expected": "5"
      },
      {
        "args": "([-3, -1, -2],)",
        "expected": "-1"
      },
      {
        "args": "([4],)",
        "expected": "4"
      }
    ],
    "level": 2
  },
  {
    "id": "even-values",
    "bugHint": "у результат іде індекс i, а треба саме число xs[i].",
    "bugKind": "індекс замість значення",
    "title": "Парні значення",
    "description": "Функція evens має повертати список парних чисел зі списку (самі числа). Зараз у результаті щось інше.",
    "fnName": "evens",
    "buggy": "def evens(xs):\n    result = []\n    for i in range(len(xs)):\n        if xs[i] % 2 == 0:\n            result.append(i)\n    return result\n",
    "solution": "def evens(xs):\n    result = []\n    for i in range(len(xs)):\n        if xs[i] % 2 == 0:\n            result.append(xs[i])\n    return result\n",
    "tests": [
      {
        "args": "([1, 2, 3, 4],)",
        "expected": "[2, 4]"
      },
      {
        "args": "([],)",
        "expected": "[]"
      },
      {
        "args": "([7],)",
        "expected": "[]"
      },
      {
        "args": "([6],)",
        "expected": "[6]"
      }
    ],
    "level": 2
  },
  {
    "id": "join-words",
    "bugHint": "цикл дописує «, » після кожного слова, тож і після останнього. Перед поверненням відріж два останні символи: return s[:-2]",
    "bugKind": "зайвий розділювач",
    "title": "Слова через кому",
    "description": "Функція join_words має повертати слова через «, » без зайвого розділювача наприкінці.",
    "fnName": "join_words",
    "buggy": "def join_words(ws):\n    s = \"\"\n    for w in ws:\n        s += w + \", \"\n    return s\n",
    "solution": "def join_words(ws):\n    s = \"\"\n    for w in ws:\n        s += w + \", \"\n    return s[:-2]\n",
    "tests": [
      {
        "args": "(['a', 'b'],)",
        "expected": "'a, b'"
      },
      {
        "args": "([],)",
        "expected": "''"
      },
      {
        "args": "(['x'],)",
        "expected": "'x'"
      }
    ],
    "level": 2
  },
  {
    "id": "average-list",
    "bugHint": "«//» ділить націло й відкидає дробову частину, потрібне звичайне ділення «/».",
    "bugKind": "ділення націло",
    "title": "Середнє списку",
    "description": "Функція average має повертати середнє арифметичне чисел списку (для порожнього списку — 0). Дробова частина губиться.",
    "fnName": "average",
    "buggy": "def average(xs):\n    if len(xs) == 0:\n        return 0\n    total = 0\n    for x in xs:\n        total += x\n    return total // len(xs)\n",
    "solution": "def average(xs):\n    if len(xs) == 0:\n        return 0\n    total = 0\n    for x in xs:\n        total += x\n    return total / len(xs)\n",
    "tests": [
      {
        "args": "([1, 2],)",
        "expected": "1.5"
      },
      {
        "args": "([],)",
        "expected": "0"
      },
      {
        "args": "([4],)",
        "expected": "4"
      },
      {
        "args": "([2, 4, 6],)",
        "expected": "4"
      }
    ],
    "level": 3
  },
  {
    "id": "all-positive",
    "bugHint": "return True виходить із функції вже на першому додатному числі, решту не перевірено. Повертай False на першому числі <= 0, а True лише після циклу.",
    "bugKind": "передчасний return",
    "bugLine": 4,
    "title": "Усі додатні",
    "description": "Функція all_positive має повертати True, лише якщо всі числа списку більші за нуль (для порожнього списку — True). Іноді відповідь дається надто рано.",
    "fnName": "all_positive",
    "buggy": "def all_positive(xs):\n    for x in xs:\n        if x > 0:\n            return True\n        else:\n            return False\n    return True\n",
    "solution": "def all_positive(xs):\n    for x in xs:\n        if x <= 0:\n            return False\n    return True\n",
    "tests": [
      {
        "args": "([1, -1],)",
        "expected": "False"
      },
      {
        "args": "([],)",
        "expected": "True"
      },
      {
        "args": "([-1, 2],)",
        "expected": "False"
      },
      {
        "args": "([1, 2],)",
        "expected": "True"
      }
    ],
    "level": 3
  },
  {
    "id": "drop-negatives",
    "bugHint": "xs.remove(x) видаляє зі списку, по якому йде цикл, і цикл перескакує наступний елемент. Збирай невід'ємні числа в новий список.",
    "bugKind": "зміна списку під час обходу",
    "bugLine": 4,
    "title": "Прибрати від'ємні",
    "description": "Функція drop_negatives має видаляти зі списку всі від'ємні числа й повертати список. Деякі від'ємні лишаються.",
    "fnName": "drop_negatives",
    "buggy": "def drop_negatives(xs):\n    for x in xs:\n        if x < 0:\n            xs.remove(x)\n    return xs\n",
    "solution": "def drop_negatives(xs):\n    result = []\n    for x in xs:\n        if x >= 0:\n            result.append(x)\n    return result\n",
    "tests": [
      {
        "args": "([1, -2, 3],)",
        "expected": "[1, 3]"
      },
      {
        "args": "([-1, -2, 3],)",
        "expected": "[3]"
      },
      {
        "args": "([],)",
        "expected": "[]"
      },
      {
        "args": "([5],)",
        "expected": "[5]"
      }
    ],
    "level": 3
  },
  {
    "id": "row-sums",
    "bugHint": "s = 0 стоїть до циклу по рядках, тож сума не обнуляється для нового рядка. Перенеси s = 0 всередину циклу.",
    "bugKind": "змінна не обнуляється",
    "title": "Суми рядків",
    "description": "Функція row_sums отримує список списків і має повертати суму кожного вкладеного списку. Суми виходять завеликі.",
    "fnName": "row_sums",
    "buggy": "def row_sums(rows):\n    sums = []\n    s = 0\n    for row in rows:\n        for x in row:\n            s += x\n        sums.append(s)\n    return sums\n",
    "solution": "def row_sums(rows):\n    sums = []\n    for row in rows:\n        s = 0\n        for x in row:\n            s += x\n        sums.append(s)\n    return sums\n",
    "tests": [
      {
        "args": "([[1, 2], [3]],)",
        "expected": "[3, 3]"
      },
      {
        "args": "([],)",
        "expected": "[]"
      },
      {
        "args": "([[]],)",
        "expected": "[0]"
      },
      {
        "args": "([[5]],)",
        "expected": "[5]"
      }
    ],
    "level": 3
  },
  {
    "id": "find-index",
    "bugHint": "else: return -1 виходить уже на першому елементі, що не збігся. Прибери else, а -1 повертай лише після циклу.",
    "bugKind": "передчасний return",
    "title": "Пошук індексу",
    "description": "Функція find має повертати індекс першого входження t у список або -1, якщо його немає. Знаходить не завжди.",
    "fnName": "find",
    "buggy": "def find(xs, t):\n    for i in range(len(xs)):\n        if xs[i] == t:\n            return i\n        else:\n            return -1\n    return -1\n",
    "solution": "def find(xs, t):\n    for i in range(len(xs)):\n        if xs[i] == t:\n            return i\n    return -1\n",
    "tests": [
      {
        "args": "([1, 2, 3], 2)",
        "expected": "1"
      },
      {
        "args": "([], 1)",
        "expected": "-1"
      },
      {
        "args": "([5], 5)",
        "expected": "0"
      },
      {
        "args": "([1, 2], 9)",
        "expected": "-1"
      }
    ],
    "level": 3
  },
  {
    "id": "palindrome",
    "bugHint": "порівнюються літери s, а не t = s.lower(), тож великі й малі літери вважаються різними.",
    "bugKind": "не та змінна",
    "title": "Паліндром",
    "description": "Функція is_palindrome має перевіряти, чи читається рядок однаково в обидва боки, не зважаючи на регістр літер. «Anna» чомусь не проходить.",
    "fnName": "is_palindrome",
    "buggy": "def is_palindrome(s):\n    t = s.lower()\n    i = 0\n    j = len(t) - 1\n    while i < j:\n        if s[i] != s[j]:\n            return False\n        i += 1\n        j -= 1\n    return True\n",
    "solution": "def is_palindrome(s):\n    t = s.lower()\n    i = 0\n    j = len(t) - 1\n    while i < j:\n        if t[i] != t[j]:\n            return False\n        i += 1\n        j -= 1\n    return True\n",
    "tests": [
      {
        "args": "('Anna',)",
        "expected": "True"
      },
      {
        "args": "('abc',)",
        "expected": "False"
      },
      {
        "args": "('',)",
        "expected": "True"
      },
      {
        "args": "('a',)",
        "expected": "True"
      }
    ],
    "level": 3
  },
  {
    "id": "fizzbuzz",
    "bugHint": "число, кратне 15, ловить перша перевірка «% 3» і повертає Fizz. Перевірку на 15 постав першою.",
    "bugKind": "порядок перевірок",
    "title": "FizzBuzz",
    "description": "Функція fizz(n) має повертати \"FizzBuzz\" для кратних і 3, і 5; \"Fizz\" для кратних 3; \"Buzz\" для кратних 5; інакше — число рядком. Деякі числа отримують не ту відповідь.",
    "fnName": "fizz",
    "buggy": "def fizz(n):\n    if n % 3 == 0:\n        return \"Fizz\"\n    if n % 5 == 0:\n        return \"Buzz\"\n    if n % 15 == 0:\n        return \"FizzBuzz\"\n    return str(n)\n",
    "solution": "def fizz(n):\n    if n % 15 == 0:\n        return \"FizzBuzz\"\n    if n % 3 == 0:\n        return \"Fizz\"\n    if n % 5 == 0:\n        return \"Buzz\"\n    return str(n)\n",
    "tests": [
      {
        "args": "(15,)",
        "expected": "'FizzBuzz'"
      },
      {
        "args": "(3,)",
        "expected": "'Fizz'"
      },
      {
        "args": "(5,)",
        "expected": "'Buzz'"
      },
      {
        "args": "(7,)",
        "expected": "'7'"
      },
      {
        "args": "(0,)",
        "expected": "'FizzBuzz'"
      }
    ],
    "level": 3
  }
];
