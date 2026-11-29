export const QUESTIONS = [
  {
    "id": "q-print-sum",
    "code": "x = 2\ny = 3\nprint(x + y * 2)",
    "prompt": "Що виведе цей код?",
    "options": [
      "10",
      "8",
      "7",
      "12"
    ],
    "answer": 1,
    "explain": "Множення виконується раніше за додавання: y * 2 = 6, потім 2 + 6 = 8."
  },
  {
    "id": "q-print-len",
    "code": "s = \"кіт\"\nprint(len(s) + 1)",
    "prompt": "Що виведе цей код?",
    "options": [
      "3",
      "4",
      "5",
      "Помилка"
    ],
    "answer": 1,
    "explain": "len(\"кіт\") рахує символи: їх 3, плюс 1 дає 4."
  },
  {
    "id": "q-floordiv",
    "code": "print(10 // 3)",
    "prompt": "Що виведе цей код?",
    "options": [
      "3",
      "3.33",
      "4",
      "1"
    ],
    "answer": 0,
    "explain": "// ділить націло й відкидає дробову частину: 10 // 3 = 3."
  },
  {
    "id": "q-mod",
    "code": "print(10 % 3)",
    "prompt": "Що виведе цей код?",
    "options": [
      "3",
      "0",
      "2",
      "1"
    ],
    "answer": 3,
    "explain": "% дає остачу від ділення: 10 = 3 * 3 + 1, остача 1."
  },
  {
    "id": "q-str-mul",
    "code": "print(\"ab\" * 3)",
    "prompt": "Що виведе цей код?",
    "options": [
      "ab3",
      "ababab",
      "aaabbb",
      "Помилка"
    ],
    "answer": 1,
    "explain": "Рядок, помножений на число, повторюється стільки разів: \"ab\" три рази."
  },
  {
    "id": "q-append",
    "code": "xs = [1, 2, 3]\nxs.append(4)\nprint(len(xs))",
    "prompt": "Що виведе цей код?",
    "options": [
      "3",
      "5",
      "4",
      "Помилка"
    ],
    "answer": 2,
    "explain": "append додає один елемент у кінець списку: було 3, стало 4."
  },
  {
    "id": "q-slice",
    "code": "s = \"Python\"\nprint(s[1:4])",
    "prompt": "Що виведе цей код?",
    "options": [
      "Pyt",
      "yth",
      "ytho",
      "yt"
    ],
    "answer": 1,
    "explain": "Зріз s[1:4] бере символи з індексами 1, 2, 3 (кінець не входить): y, t, h."
  },
  {
    "id": "q-pow",
    "code": "print(2 ** 3)",
    "prompt": "Що виведе цей код?",
    "options": [
      "8",
      "6",
      "9",
      "5"
    ],
    "answer": 0,
    "explain": "** це піднесення до степеня: 2 * 2 * 2 = 8."
  },
  {
    "id": "q-range-end",
    "code": "for i in range(3):\n    print(i, end=\"\")",
    "prompt": "Що виведе цей код?",
    "options": [
      "123",
      "0123",
      "012",
      "0 1 2"
    ],
    "answer": 2,
    "explain": "range(3) дає 0, 1, 2 (без 3), а end=\"\" прибирає перенос рядка між ними."
  },
  {
    "id": "q-sorted",
    "code": "xs = [3, 1, 2]\nprint(sorted(xs)[0])",
    "prompt": "Що виведе цей код?",
    "options": [
      "3",
      "1",
      "2",
      "[1, 2, 3]"
    ],
    "answer": 1,
    "explain": "sorted повертає новий відсортований список [1, 2, 3], а [0] бере перший елемент."
  },
  {
    "id": "q-dict-key",
    "code": "d = {\"a\": 1}\nprint(d[\"b\"])",
    "prompt": "Що виведе цей код?",
    "options": [
      "Помилка",
      "0",
      "None",
      "1"
    ],
    "answer": 0,
    "explain": "Ключа \"b\" у словнику нема, тому d[\"b\"] кидає KeyError. Без помилки працює d.get(\"b\")."
  },
  {
    "id": "q-truediv",
    "code": "print(7 / 2)",
    "prompt": "Що виведе цей код?",
    "options": [
      "3",
      "3.5",
      "4",
      "3.0"
    ],
    "answer": 1,
    "explain": "/ завжди ділить «по-справжньому» й повертає float: 7 / 2 = 3.5."
  },
  {
    "id": "q-str-immutable",
    "code": "s = \"abc\"\ns[0] = \"x\"\nprint(s)",
    "prompt": "Що виведе цей код?",
    "options": [
      "xbc",
      "abc",
      "x",
      "Помилка"
    ],
    "answer": 3,
    "explain": "Рядки в Python незмінні: s[0] = \"x\" кидає TypeError."
  },
  {
    "id": "q-alias",
    "code": "xs = [1, 2, 3]\nys = xs\nys.append(4)\nprint(xs)",
    "prompt": "Що виведе цей код?",
    "options": [
      "[1, 2, 3, 4]",
      "[1, 2, 3]",
      "[4]",
      "Помилка"
    ],
    "answer": 0,
    "explain": "ys = xs не копіює список, а дає йому друге ім'я. append через ys змінює той самий список."
  },
  {
    "id": "q-bool-empty",
    "code": "print(bool(\"\"))",
    "prompt": "Що виведе цей код?",
    "options": [
      "True",
      "False",
      "0",
      "None"
    ],
    "answer": 1,
    "explain": "Порожній рядок вважається хибним, тому bool(\"\") дає False."
  },
  {
    "id": "q-range-len",
    "code": "print(len(range(2, 7)))",
    "prompt": "Що виведе цей код?",
    "options": [
      "4",
      "6",
      "5",
      "7"
    ],
    "answer": 2,
    "explain": "range(2, 7) дає 2, 3, 4, 5, 6: п'ять чисел, бо 7 не входить."
  },
  {
    "id": "q-accum",
    "code": "t = 0\nfor i in range(1, 4):\n    t += i\nprint(t)",
    "prompt": "Що виведе цей код?",
    "options": [
      "3",
      "6",
      "10",
      "7"
    ],
    "answer": 1,
    "explain": "range(1, 4) дає 1, 2, 3, а сума 1 + 2 + 3 = 6."
  },
  {
    "id": "q-count",
    "code": "print(\"Hello\".lower().count(\"l\"))",
    "prompt": "Що виведе цей код?",
    "options": [
      "1",
      "2",
      "3",
      "4"
    ],
    "answer": 1,
    "explain": "lower() робить \"hello\", у ньому дві літери l."
  },
  {
    "id": "q-scope",
    "code": "x = 10\ndef f():\n    x = 5\nf()\nprint(x)",
    "prompt": "Що виведе цей код?",
    "options": [
      "10",
      "5",
      "15",
      "Помилка"
    ],
    "answer": 0,
    "explain": "x = 5 усередині функції створює нову локальну змінну. Глобальна x лишається 10."
  },
  {
    "id": "q-int-add",
    "code": "print(int(\"12\") + int(\"3\"))",
    "prompt": "Що виведе цей код?",
    "options": [
      "123",
      "9",
      "15",
      "Помилка"
    ],
    "answer": 2,
    "explain": "int перетворює рядки на числа, тому це 12 + 3 = 15, а не склеювання рядків."
  }
];
