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
    "answer": 1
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
    "answer": 1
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
    "answer": 0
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
    "answer": 3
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
    "answer": 1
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
    "answer": 2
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
    "answer": 1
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
    "answer": 0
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
    "answer": 2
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
    "answer": 1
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
    "answer": 0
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
    "answer": 1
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
    "answer": 3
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
    "answer": 0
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
    "answer": 1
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
    "answer": 2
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
    "answer": 1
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
    "answer": 1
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
    "answer": 0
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
    "answer": 2
  }
];
