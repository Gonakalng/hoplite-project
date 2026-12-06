#define _CRT_SECURE_NO_WARNINGS
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <limits.h>
#include <math.h>
#ifdef _WIN32
#include <windows.h>
#endif

#define N 4000
#define PAGE 20
#define FIO_LEN 30
#define DATE_LEN 10
#define LAWYER_LEN 22
#define KEY_LEN 3
#define DB_NAME "testBase3.dat"
#define PACK_NAME "testBase3_packed.dat"

struct Record {
    char fio[FIO_LEN];
    unsigned short sum;
    char date[DATE_LEN];
    char lawyer[LAWYER_LEN];
};

_Static_assert(sizeof(unsigned short) == 2, "Expected 16-bit deposit sum");
_Static_assert(sizeof(struct Record) == 64, "Unexpected record layout");

struct SearchNode {
    struct Record *data;
    struct SearchNode *next;
};

struct SearchQueue {
    struct SearchNode *head;
    struct SearchNode *tail;
    int size;
};

typedef struct Vertex {
    unsigned short key;
    struct SearchQueue records;
    struct Vertex *left;
    struct Vertex *right;
} Vertex;

void PutCp866(unsigned char c) {
    unsigned u = c;
    if (u < 0x80) {
        putchar(u ? (int)u : ' ');
        return;
    }
    if (u <= 0xAF) u = u - 0x80 + 0x410;
    else if (u >= 0xE0 && u <= 0xEF) u = u - 0xE0 + 0x440;
    else if (u == 0xF0) u = 0x401;
    else if (u == 0xF1) u = 0x451;
    else {
        putchar('.');
        return;
    }
    putchar((int)(0xC0 | (u >> 6)));
    putchar((int)(0x80 | (u & 0x3F)));
}

void PrintField(const char *text, int capacity, int width) {
    int len = 0, i;
    while (len < capacity && text[len] != '\0') len++;
    while (len > 0 && text[len - 1] == ' ') len--;
    for (i = 0; i < len; i++) PutCp866((unsigned char)text[i]);
    for (i = len; i < width; i++) putchar(' ');
}

void PrintText(const char *text, int width) {
    int chars = 0;
    const char *p;
    for (p = text; *p; p++)
        if (((unsigned char)*p & 0xC0) != 0x80) chars++;
    printf("%s", text);
    for (; chars < width; chars++) putchar(' ');
}

int ToCp866(const char *s, char *out, int max) {
    const unsigned char *p = (const unsigned char *)s;
    int n = 0;
    while (*p == ' ' || *p == '\t') p++;
    while (*p && *p != ' ' && *p != '\t' && *p != '\n' && *p != '\r' && n < max) {
        unsigned u = *p++;
        if ((u == 0xD0 || u == 0xD1) && (*p & 0xC0) == 0x80) {
            u = ((u & 0x1F) << 6) | (*p++ & 0x3F);
            if (u >= 0x410 && u < 0x440) u = u - 0x410 + 0x80;
            else if (u >= 0x440 && u < 0x450) u = u - 0x440 + 0xE0;
            else if (u == 0x401) u = 0xF0;
            else if (u == 0x451) u = 0xF1;
            else return -1;
        }
        out[n++] = (char)u;
    }
    return n;
}

char UpperCp866(char c) {
    unsigned u = (unsigned char)c;
    if (u >= 0xA0 && u <= 0xAF) return (char)(u - 0x20);
    if (u >= 0xE0 && u <= 0xEF) return (char)(u - 0x50);
    if (u == 0xF1) return (char)0xF0;
    return c;
}

char LowerCp866(char c) {
    unsigned u = (unsigned char)c;
    if (u >= 0x80 && u <= 0x8F) return (char)(u + 0x20);
    if (u >= 0x90 && u <= 0x9F) return (char)(u + 0x50);
    if (u == 0xF0) return (char)0xF1;
    return c;
}

int CompareBytes(const char *a, const char *b, int n) {
    int i;
    for (i = 0; i < n; i++)
        if (a[i] != b[i]) return (unsigned char)a[i] - (unsigned char)b[i];
    return 0;
}

int CompareRecords(const struct Record *a, const struct Record *b) {
    int c = CompareBytes(a->fio, b->fio, FIO_LEN);
    return c ? c : (int)a->sum - (int)b->sum;
}

void QuickSort(struct Record **a, int L, int R) {
    while (L < R) {
        struct Record *x = a[L + (R - L) / 2], *t;
        int i = L, j = R;
        while (i <= j) {
            while (CompareRecords(a[i], x) < 0) i++;
            while (CompareRecords(a[j], x) > 0) j--;
            if (i <= j) {
                t = a[i];
                a[i] = a[j];
                a[j] = t;
                i++;
                j--;
            }
        }
        if (j - L < R - i) {
            QuickSort(a, L, j);
            L = i;
        } else {
            QuickSort(a, i, R);
            R = j;
        }
    }
}

void InitSearchQueue(struct SearchQueue *q) {
    q->head = q->tail = NULL;
    q->size = 0;
}

int EnqueueSearch(struct SearchQueue *q, struct Record *r) {
    struct SearchNode *node = malloc(sizeof(struct SearchNode));
    if (node == NULL) return 0;
    node->data = r;
    node->next = NULL;
    if (q->head != NULL)
        q->tail->next = node;
    else
        q->head = node;
    q->tail = node;
    q->size++;
    return 1;
}

void ClearSearchQueue(struct SearchQueue *q) {
    struct SearchNode *cur = q->head;
    while (cur) {
        struct SearchNode *tmp = cur;
        cur = cur->next;
        free(tmp);
    }
    q->head = q->tail = NULL;
    q->size = 0;
}

int BinarySearchIndex(struct Record **index, int n, const char *key, struct SearchQueue *q) {
    int L = 0, R = n - 1, m, i;
    ClearSearchQueue(q);
    if (n <= 0) return -1;
    while (L < R) {
        m = L + (R - L) / 2;
        if (CompareBytes(index[m]->fio, key, KEY_LEN) < 0)
            L = m + 1;
        else
            R = m;
    }
    if (CompareBytes(index[R]->fio, key, KEY_LEN) != 0) return -1;
    for (i = R; i < n && CompareBytes(index[i]->fio, key, KEY_LEN) == 0; i++) {
        if (!EnqueueSearch(q, index[i])) {
            ClearSearchQueue(q);
            return -2;
        }
    }
    return R;
}

void PrintHeader(void) {
    PrintText("N", 4);
    printf(" | ");
    PrintText("ФИО вкладчика", FIO_LEN);
    printf(" | ");
    PrintText("Сумма", 5);
    printf(" | ");
    PrintText("Дата", DATE_LEN);
    printf(" | ФИО адвоката\n");
    printf("-----+--------------------------------+-------+------------+----------------------\n");
}

void PrintRecord(const struct Record *r, int num) {
    printf("%4d | ", num);
    PrintField(r->fio, FIO_LEN, FIO_LEN);
    printf(" | %5u | ", r->sum);
    PrintField(r->date, DATE_LEN, DATE_LEN);
    printf(" | ");
    PrintField(r->lawyer, LAWYER_LEN, 0);
    putchar('\n');
}

void PrintPage(struct Record **index, int loaded, int start) {
    int end = start + PAGE, i;
    if (end > loaded) end = loaded;
    PrintHeader();
    for (i = start; i < end; i++)
        PrintRecord(index[i], i + 1);
}

void PrintSearchQueue(const struct SearchQueue *q) {
    struct SearchNode *p;
    int num = 1;
    if (q->size == 0) {
        printf("Очередь пуста\n");
        return;
    }
    printf("Размер очереди: %d\n", q->size);
    PrintHeader();
    for (p = q->head; p != NULL; p = p->next)
        PrintRecord(p->data, num++);
}

int ReadLine(char *buf, int capacity) {
    fflush(stdout);
    if (fgets(buf, capacity, stdin) == NULL) return 0;
    if (strchr(buf, '\n') == NULL) {
        int ch;
        while ((ch = getchar()) != '\n' && ch != EOF) {}
    }
    return 1;
}

int ParseNumber(const char *text, int *number) {
    char *end;
    long value;
    errno = 0;
    value = strtol(text, &end, 10);
    if (end == text || errno == ERANGE || value < INT_MIN || value > INT_MAX)
        return 0;
    end += strspn(end, " \t\r\n");
    if (*end != '\0') return 0;
    *number = (int)value;
    return 1;
}

void ViewDatabase(struct Record **index, int loaded, const char *title) {
    int page = 0, maxPage = (loaded + PAGE - 1) / PAGE, end, num;
    char buf[64], ch;
    printf("\n%s\n", title);
    if (loaded == 0) {
        printf("База данных пуста\n");
        return;
    }
    while (1) {
        end = (page + 1) * PAGE;
        if (end > loaded) end = loaded;
        printf("\n--- страница %d из %d (записи %d-%d) ---\n", page + 1, maxPage, page * PAGE + 1, end);
        PrintPage(index, loaded, page * PAGE);
        printf("\n[n] дальше  [p] назад  [g] перейти  [q] меню: ");
        if (!ReadLine(buf, sizeof(buf))) return;
        ch = buf[strspn(buf, " \t")];
        if (ch == 'q' || ch == 'Q') {
            return;
        } else if (ch == 'n' || ch == 'N' || ch == '\n' || ch == '\r') {
            if (page + 1 < maxPage) page++;
            else printf("Последняя страница\n");
        } else if (ch == 'p' || ch == 'P') {
            if (page > 0) page--;
            else printf("Первая страница\n");
        } else if (ch == 'g' || ch == 'G') {
            printf("Введите номер страницы (1-%d): ", maxPage);
            if (!ReadLine(buf, sizeof(buf))) return;
            if (ParseNumber(buf, &num) && num >= 1 && num <= maxPage)
                page = num - 1;
            else
                printf("Неверный номер страницы\n");
        }
    }
}

void ViewByNumber(struct Record **index, int loaded) {
    char buf[64];
    int num, start, end;
    printf("\n=== Переход к записи по номеру ===\n");
    while (1) {
        printf("\nВведите номер записи (1-%d) или 0 для возврата: ", loaded);
        if (!ReadLine(buf, sizeof(buf))) return;
        if (!ParseNumber(buf, &num)) {
            printf("Неверный ввод\n");
            continue;
        }
        if (num == 0) return;
        if (num < 1 || num > loaded) {
            printf("Номер вне диапазона\n");
            continue;
        }
        start = ((num - 1) / PAGE) * PAGE;
        end = start + PAGE;
        if (end > loaded) end = loaded;
        printf("\n--- записи %d .. %d (запрошена %d) ---\n", start + 1, end, num);
        PrintPage(index, loaded, start);
    }
}

void FreeTreePool(Vertex *pool, int count) {
    int i;
    for (i = 0; i < count; i++) ClearSearchQueue(&pool[i].records);
    free(pool);
}

int BuildA1FromQueue(const struct SearchQueue *q, Vertex **pool, Vertex **order, int *count, Vertex **root) {
    Vertex *v = calloc((size_t)q->size, sizeof(Vertex)), **pp, *x;
    struct SearchNode *p;
    int n = 0, i, j;
    *pool = v;
    *count = 0;
    *root = NULL;
    if (v == NULL) return 0;
    for (p = q->head; p != NULL; p = p->next) {
        pp = root;
        while (*pp && (*pp)->key != p->data->sum)
            pp = p->data->sum < (*pp)->key ? &(*pp)->left : &(*pp)->right;
        if (*pp == NULL) {
            *pp = &v[n++];
            (*pp)->key = p->data->sum;
            *count = n;
        }
        if (!EnqueueSearch(&(*pp)->records, p->data)) return 0;
    }
    for (i = 0; i < n; i++) {
        x = &v[i];
        x->left = x->right = NULL;
        for (j = i - 1; j >= 0 && order[j]->records.size < x->records.size; j--) order[j + 1] = order[j];
        order[j + 1] = x;
    }
    *root = NULL;
    for (i = 0; i < n; i++) {
        pp = root;
        while (*pp) pp = order[i]->key < (*pp)->key ? &(*pp)->left : &(*pp)->right;
        *pp = order[i];
    }
    return 1;
}

void LKP(const Vertex *p, int *num) {
    struct SearchNode *r;
    if (p == NULL) return;
    LKP(p->left, num);
    for (r = p->records.head; r != NULL; r = r->next)
        PrintRecord(r->data, (*num)++);
    LKP(p->right, num);
}

int TreeHeight(const Vertex *p) {
    int l, r;
    if (p == NULL) return 0;
    l = TreeHeight(p->left);
    r = TreeHeight(p->right);
    return 1 + (l > r ? l : r);
}

long WeightedPath(const Vertex *p, int level) {
    if (p == NULL) return 0;
    return (long)p->records.size * level + WeightedPath(p->left, level + 1) + WeightedPath(p->right, level + 1);
}

const Vertex *SearchTree(const Vertex *p, int key) {
    while (p != NULL) {
        if (key == p->key) return p;
        p = key < p->key ? p->left : p->right;
    }
    return NULL;
}

void ViewTreeFromQueue(const struct SearchQueue *q) {
    Vertex *pool, *root, **order;
    const Vertex *found;
    char buf[64];
    int count, num = 1, i, sum;
    if (q->size == 0) {
        printf("Очередь пуста\n");
        return;
    }
    order = malloc((size_t)q->size * sizeof(*order));
    if (order == NULL || !BuildA1FromQueue(q, &pool, order, &count, &root)) {
        fprintf(stderr, "Ошибка памяти при построении дерева\n");
        free(order);
        FreeTreePool(pool, count);
        return;
    }
    printf("\n=== Дерево оптимального поиска A1 из очереди (ключ: сумма вклада) ===\n");
    printf("Порядок добавления вершин, ключ(вес): ");
    for (i = 0; i < count; i++) printf("%u(%d) ", order[i]->key, order[i]->records.size);
    printf("\n\n");
    PrintHeader();
    LKP(root, &num);
    printf("\nВершин: %d, записей: %d, высота: %d, средневзвешенная высота: %.3f\n",
           count, q->size, TreeHeight(root), (double)WeightedPath(root, 1) / q->size);
    while (1) {
        printf("\nВведите сумму вклада (0-%u), или -1 для возврата: ", USHRT_MAX);
        if (!ReadLine(buf, sizeof(buf))) break;
        if (!ParseNumber(buf, &sum) || sum < -1 || sum > USHRT_MAX) {
            printf("Неверная сумма\n");
            continue;
        }
        if (sum == -1) break;
        found = SearchTree(root, sum);
        if (found == NULL)
            printf("Записей с суммой вклада %d нет\n", sum);
        else {
            printf("\nЗаписи с суммой вклада %d:\n", sum);
            PrintSearchQueue(&found->records);
        }
    }
    free(order);
    FreeTreePool(pool, count);
}

void SearchByKey(struct Record **index, int loaded) {
    char buf[64], key[KEY_LEN];
    struct SearchQueue q;
    int pos, i;
    InitSearchQueue(&q);
    printf("\n=== Быстрый поиск по фамилии (ключ) ===\n");
    printf("Введите первые три буквы фамилии: ");
    if (!ReadLine(buf, sizeof(buf))) return;
    if (ToCp866(buf, key, KEY_LEN) != KEY_LEN) {
        printf("Неверный ввод: нужно не меньше трёх букв фамилии\n");
        return;
    }
    key[0] = UpperCp866(key[0]);
    for (i = 1; i < KEY_LEN; i++) key[i] = LowerCp866(key[i]);
    pos = BinarySearchIndex(index, loaded, key, &q);
    if (pos == -2) {
        fprintf(stderr, "Ошибка памяти\n");
        return;
    }
    printf("\n");
    if (pos == -1) {
        printf("Записей с ключом фамилии «");
        PrintField(key, KEY_LEN, 0);
        printf("» не найдено\n");
        return;
    }
    printf("Записи с ключом фамилии «");
    PrintField(key, KEY_LEN, 0);
    printf("» (позиции %d-%d в упорядоченной базе):\n", pos + 1, pos + q.size);
    PrintSearchQueue(&q);
    ViewTreeFromQueue(&q);
    ClearSearchQueue(&q);
}

void PackDatabase(const unsigned char *data, long total, int len[256], char code[256][40]) {
    FILE *f = fopen(PACK_NAME, "wb");
    long i, outBytes = 0;
    int b, bits = 0;
    unsigned char acc = 0;
    if (!f) {
        printf("Не удалось создать файл %s\n", PACK_NAME);
        return;
    }
    for (i = 0; i < total; i++) {
        for (b = 0; b < len[data[i]]; b++) {
            acc = (unsigned char)((acc << 1) | (code[data[i]][b] - '0'));
            if (++bits == 8) {
                fputc(acc, f);
                outBytes++;
                bits = 0;
                acc = 0;
            }
        }
    }
    if (bits) {
        fputc((unsigned char)(acc << (8 - bits)), f);
        outBytes++;
    }
    fclose(f);
    printf("Упакованная база (файл %s): %ld байт из %ld\n", PACK_NAME, outBytes, total);
    printf("Коэффициент сжатия:         %.4f (%.2f%% от исходного размера)\n",
           (double)total / outBytes, 100.0 * outBytes / total);
}

void KodShannon(const struct Record *base, int loaded) {
    const unsigned char *data = (const unsigned char *)base;
    long total = (long)loaded * (long)sizeof(struct Record), freq[256] = {0}, cum = 0, i;
    unsigned long long x;
    int sym[256], len[256], m = 0, c, j, k;
    char code[256][40];
    double P, H = 0.0, Lcp = 0.0, kraft = 0.0;
    if (total == 0) {
        printf("База данных пуста\n");
        return;
    }
    for (i = 0; i < total; i++) freq[data[i]]++;
    for (c = 0; c < 256; c++) {
        if (freq[c] == 0) continue;
        for (j = m - 1; j >= 0 && freq[sym[j]] < freq[c]; j--) sym[j + 1] = sym[j];
        sym[j + 1] = c;
        m++;
    }
    printf("\nКод Шеннона (файл %s):\n", DB_NAME);
    printf("  -----+------+----------+----------+----+-------------------------\n");
    printf("   Байт| Симв |   P_i    |   Q_i    | Li | Кодовое слово\n");
    printf("  -----+------+----------+----------+----+-------------------------\n");
    for (k = 0; k < m; k++) {
        c = sym[k];
        for (len[c] = 0; (unsigned long long)freq[c] << len[c] < (unsigned long long)total; len[c]++) {}
        for (x = (unsigned long long)cum, j = 0; j < len[c]; j++) {
            x <<= 1;
            code[c][j] = x >= (unsigned long long)total ? '1' : '0';
            if (x >= (unsigned long long)total) x -= (unsigned long long)total;
        }
        code[c][len[c]] = '\0';
        P = (double)freq[c] / total;
        H -= P * log2(P);
        Lcp += P * len[c];
        kraft += ldexp(1.0, -len[c]);
        printf("   %3d |  ", c);
        if (c >= 32 && c < 127) printf("%c  ", c);
        else if ((c >= 0x80 && c <= 0xAF) || (c >= 0xE0 && c <= 0xF1)) {
            PutCp866((unsigned char)c);
            printf("  ");
        } else printf(".  ");
        printf(" | %8.6f | %8.6f | %2d | %s\n", P, (double)cum / total, len[c], code[c]);
        cum += freq[c];
    }
    printf("  -----+------+----------+----------+----+-------------------------\n");
    printf("Всего байтов в базе:        %ld\n", total);
    printf("Уникальных символов (n):    %d\n", m);
    printf("Энтропия базы H:            %.4f бит/симв\n", H);
    printf("Средняя длина кода Lср:     %.4f бит/симв\n", Lcp);
    printf("Избыточность (Lср - H):     %.4f бит/симв\n", Lcp - H);
    printf("Сумма Крафта (<= 1):        %.6f (%s)\n", kraft, kraft <= 1.0 + 1e-9 ? "выполнено" : "ОШИБКА");
    printf("Проверка H <= Lср < H + 1:  %.4f <= %.4f < %.4f (%s)\n", H, Lcp, H + 1.0,
           (Lcp >= H && Lcp < H + 1.0) ? "выполнено" : "ОШИБКА");
    PackDatabase(data, total, len, code);
}

int main(void) {
    FILE *f;
    struct Record *base, **idxOrig, **idxSorted;
    int loaded, i, choice;
    char buf[64];
#ifdef _WIN32
    SetConsoleOutputCP(65001);
    SetConsoleCP(866);
#endif
    f = fopen(DB_NAME, "rb");
    if (!f) {
        printf("Не удалось открыть файл %s\n", DB_NAME);
        return 1;
    }
    base = malloc(N * sizeof(struct Record));
    idxOrig = malloc(N * sizeof(*idxOrig));
    idxSorted = malloc(N * sizeof(*idxSorted));
    if (base == NULL || idxOrig == NULL || idxSorted == NULL) {
        fprintf(stderr, "Ошибка памяти\n");
        fclose(f);
        free(base);
        free(idxOrig);
        free(idxSorted);
        return 1;
    }
    loaded = (int)fread(base, sizeof(struct Record), N, f);
    if (ferror(f)) {
        fprintf(stderr, "Ошибка чтения файла\n");
        fclose(f);
        free(base);
        free(idxOrig);
        free(idxSorted);
        return 1;
    }
    fclose(f);
    for (i = 0; i < loaded; i++) idxOrig[i] = idxSorted[i] = &base[i];
    QuickSort(idxSorted, 0, loaded - 1);

    printf("Загружено записей: %d\n", loaded);
    while (1) {
        printf("\nМЕНЮ\n");
        printf(" 1 — просмотр исходной базы (порядок файла)\n");
        printf(" 2 — просмотр упорядоченной базы (ФИО + сумма вклада)\n");
        printf(" 3 — переход к строке с заданным номером\n");
        printf(" 4 — поиск по ключу, очередь и дерево оптимального поиска (A1) по сумме вклада\n");
        printf(" 5 — кодирование базы данных (код Шеннона)\n");
        printf(" 0 — выход\n");
        printf("Выбор: ");
        if (!ReadLine(buf, sizeof(buf))) break;
        if (!ParseNumber(buf, &choice)) {
            printf("Неверный ввод\n");
            continue;
        }
        if (choice == 0) break;
        else if (choice == 1)
            ViewDatabase(idxOrig, loaded, "Исходная база (в порядке файла):");
        else if (choice == 2)
            ViewDatabase(idxSorted, loaded, "Упорядоченная база (ФИО + сумма вклада):");
        else if (choice == 3)
            ViewByNumber(idxSorted, loaded);
        else if (choice == 4)
            SearchByKey(idxSorted, loaded);
        else if (choice == 5)
            KodShannon(base, loaded);
        else
            printf("Нет такого пункта\n");
    }
    free(idxOrig);
    free(idxSorted);
    free(base);
    return 0;
}
