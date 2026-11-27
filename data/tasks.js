export const TASKS = [
  {
    "id": "sum-list",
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
  }
];
