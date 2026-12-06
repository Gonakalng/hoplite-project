#include <stdio.h>
#include <stdlib.h>
#include <errno.h>
#include <limits.h>
#include <math.h>

#ifdef _WIN32
#include <windows.h>
#endif

#define N 4000
#define FIO_LEN 30
#define DATE_LEN 10
#define LAWYER_LEN 22
#define SKEY 3
#define PAGE 20

struct Record {
    char fio[FIO_LEN];
    unsigned short int sum;
    char date[DATE_LEN];
    char lawyer[LAWYER_LEN];
};

_Static_assert(sizeof(unsigned short int) == 2, "Expected 16-bit deposit sum");
_Static_assert(sizeof(struct Record) == 64, "Unexpected CP866 record layout");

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
    int data;
    int w;
    struct SearchQueue records;
    struct Vertex *left;
    struct Vertex *right;
} Vertex;

static const unsigned short CP866_TO_UNICODE[128] = {
    0x0410,0x0411,0x0412,0x0413,0x0414,0x0415,0x0416,0x0417,
    0x0418,0x0419,0x041A,0x041B,0x041C,0x041D,0x041E,0x041F,
    0x0420,0x0421,0x0422,0x0423,0x0424,0x0425,0x0426,0x0427,
    0x0428,0x0429,0x042A,0x042B,0x042C,0x042D,0x042E,0x042F,
    0x0430,0x0431,0x0432,0x0433,0x0434,0x0435,0x0436,0x0437,
    0x0438,0x0439,0x043A,0x043B,0x043C,0x043D,0x043E,0x043F,
    0x2591,0x2592,0x2593,0x2502,0x2524,0x2561,0x2562,0x2556,
    0x2555,0x2563,0x2551,0x2557,0x255D,0x255C,0x255B,0x2510,
    0x2514,0x2534,0x252C,0x251C,0x2500,0x253C,0x255E,0x255F,
    0x255A,0x2554,0x2569,0x2566,0x2560,0x2550,0x256C,0x2567,
    0x2568,0x2564,0x2565,0x2559,0x2558,0x2552,0x2553,0x256B,
    0x256A,0x2518,0x250C,0x2588,0x2584,0x258C,0x2590,0x2580,
    0x0440,0x0441,0x0442,0x0443,0x0444,0x0445,0x0446,0x0447,
    0x0448,0x0449,0x044A,0x044B,0x044C,0x044D,0x044E,0x044F,
    0x0401,0x0451,0x0404,0x0454,0x0407,0x0457,0x040E,0x045E,
    0x00B0,0x2219,0x00B7,0x221A,0x2116,0x00A4,0x25A0,0x00A0
};

void cp866_to_utf8(const char *src, int len, char *dst, int dstlen) {
    int i, pos = 0;
    if (dstlen <= 0) return;
    for (i = 0; i < len && pos < dstlen - 4; i++) {
        unsigned char c = (unsigned char)src[i];
        if (c == 0) break;
        if (c < 128) {
            dst[pos++] = (char)c;
        } else {
            unsigned short u = CP866_TO_UNICODE[c - 128];
            if (u < 0x800) {
                dst[pos++] = (char)(0xC0 | (u >> 6));
                dst[pos++] = (char)(0x80 | (u & 0x3F));
            } else {
                dst[pos++] = (char)(0xE0 | (u >> 12));
                dst[pos++] = (char)(0x80 | ((u >> 6) & 0x3F));
                dst[pos++] = (char)(0x80 | (u & 0x3F));
            }
        }
    }
    while (pos > 0 && (dst[pos - 1] == ' ' || dst[pos - 1] == '\0')) pos--;
    dst[pos] = '\0';
}

int utf8_to_cp866(const char *src, unsigned char *dst, int dstlen) {
    int i = 0, pos = 0, j;
    unsigned short u;

    while (src[i] != '\0' && pos < dstlen) {
        unsigned char c = (unsigned char)src[i];
        if (c == '\n' || c == '\r') break;
        if (c < 0x80) {
            dst[pos++] = c;
            i++;
            continue;
        }
        if ((c & 0xE0) == 0xC0) {
            if (src[i + 1] == '\0') break;
            u = (unsigned short)(((c & 0x1F) << 6) | ((unsigned char)src[i + 1] & 0x3F));
            i += 2;
        } else if ((c & 0xF0) == 0xE0) {
            if (src[i + 1] == '\0' || src[i + 2] == '\0') break;
            u = (unsigned short)(((c & 0x0F) << 12) |
                (((unsigned char)src[i + 1] & 0x3F) << 6) |
                ((unsigned char)src[i + 2] & 0x3F));
            i += 3;
        } else {
            i++;
            continue;
        }
        for (j = 0; j < 128; j++) {
            if (CP866_TO_UNICODE[j] == u) {
                dst[pos++] = (unsigned char)(j + 128);
                break;
            }
        }
        if (j == 128) dst[pos++] = '?';
    }
    return pos;
}


unsigned char UpperCp866(unsigned char c) {
    if (c >= 0xA0 && c <= 0xAF) return (unsigned char)(c - 0x20);
    if (c >= 0xE0 && c <= 0xEF) return (unsigned char)(c - 0x50);
    if (c == 0xF1) return 0xF0;
    return c;
}

unsigned char LowerCp866(unsigned char c) {
    if (c >= 0x80 && c <= 0x8F) return (unsigned char)(c + 0x20);
    if (c >= 0x90 && c <= 0x9F) return (unsigned char)(c + 0x50);
    if (c == 0xF0) return 0xF1;
    return c;
}

int CompareRecords(const struct Record *a, const struct Record *b) {
    for (int i = 0; i < FIO_LEN; i++) {
        unsigned char x = (unsigned char)a->fio[i];
        unsigned char y = (unsigned char)b->fio[i];
        if (x < y) return -1;
        if (x > y) return 1;
    }
    if (a->sum < b->sum) return -1;
    if (a->sum > b->sum) return 1;
    return 0;
}

void QuickSort(struct Record **A, int L, int R) {
    while (L < R) {
        struct Record *x = A[L + (R - L) / 2], *t;
        int i = L, j = R;
        while (i <= j) {
            while (CompareRecords(A[i], x) < 0) i++;
            while (CompareRecords(A[j], x) > 0) j--;
            if (i <= j) {
                t = A[i];
                A[i] = A[j];
                A[j] = t;
                i++;
                j--;
            }
        }
        if (j - L < R - i) {
            QuickSort(A, L, j);
            L = i;
        } else {
            QuickSort(A, i, R);
            R = j;
        }
    }
}

int GetFirstThreeLettersCp866(const char *input, unsigned char *out_cp866, int out_cap) {
    unsigned char raw[64];
    int len = utf8_to_cp866(input, raw, sizeof(raw));
    int i = 0, out_pos = 0, letters = 0;

    while (i < len && raw[i] == ' ') i++;
    while (i < len && raw[i] != ' ' && raw[i] != '\t' && letters < SKEY && out_pos < out_cap) {
        out_cp866[out_pos++] = letters == 0 ? UpperCp866(raw[i]) : LowerCp866(raw[i]);
        i++;
        letters++;
    }
    return letters;
}

int CompareRecordKeyCp866(const struct Record *rec, const unsigned char *key, int key_len) {
    for (int i = 0; i < key_len; i++) {
        unsigned char a = (unsigned char)rec->fio[i];
        unsigned char b = key[i];
        if (a < b) return -1;
        if (a > b) return 1;
    }
    return 0;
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

int BinarySearchIndex(struct Record **index, int n, const unsigned char *key,
                      int key_len, struct SearchQueue *q, int *comparisons) {
    ClearSearchQueue(q);
    *comparisons = 0;
    if (n <= 0) return -1;
    int L = 0, R = n - 1;

    while (L < R) {
        int m = L + (R - L) / 2;
        (*comparisons)++;
        if (CompareRecordKeyCp866(index[m], key, key_len) < 0)
            L = m + 1;
        else
            R = m;
    }

    (*comparisons)++;
    if (CompareRecordKeyCp866(index[R], key, key_len) != 0) return -1;

    for (int i = R; i < n; i++) {
        if (i > R) (*comparisons)++;
        if (CompareRecordKeyCp866(index[i], key, key_len) != 0) break;
        if (!EnqueueSearch(q, index[i])) {
            ClearSearchQueue(q);
            return -2;
        }
    }
    return R;
}

int DisplayWidth(const char *s) {
    int i, w = 0;
    for (i = 0; s[i] != '\0'; i++) {
        if (((unsigned char)s[i] & 0xC0) != 0x80) w++;
    }
    return w;
}

void PrintAlignedField(const char *text, int width) {
    int w = DisplayWidth(text);
    printf("%s", text);
    for (int i = w; i < width; i++) putchar(' ');
}

void PrintRecord(struct Record *r, int num) {
    char fio_u[128], date_u[32], lawyer_u[96];
    cp866_to_utf8(r->fio, FIO_LEN, fio_u, sizeof(fio_u));
    cp866_to_utf8(r->date, DATE_LEN, date_u, sizeof(date_u));
    cp866_to_utf8(r->lawyer, LAWYER_LEN, lawyer_u, sizeof(lawyer_u));

    printf("%4d | ", num);
    PrintAlignedField(fio_u, 30);
    printf(" | %5u | %-10s | ", (unsigned)r->sum, date_u);
    PrintAlignedField(lawyer_u, 22);
    printf("\n");
}

void PrintHeader(void) {
    printf("%-4s | ", "N");
    PrintAlignedField("ФИО вкладчика", 30);
    printf(" | ");
    PrintAlignedField("Сумма", 5);
    printf(" | ");
    PrintAlignedField("Дата", 10);
    printf(" | ");
    PrintAlignedField("ФИО адвоката", 22);
    printf("\n");
    printf("-----+--------------------------------+-------+------------+-----------------------\n");
}

void PrintPage(struct Record **index, int loaded, int start) {
    int end = start + PAGE;
    if (end > loaded) end = loaded;

    PrintHeader();
    for (int i = start; i < end; i++)
        PrintRecord(index[i], i + 1);
}

int ReadLine(char *buf, int capacity) {
    int has_nl = 0;
    fflush(stdout);
    if (fgets(buf, capacity, stdin) == NULL) return 0;
    for (int i = 0; buf[i] != '\0'; i++) {
        if (buf[i] == '\n') {
            has_nl = 1;
            break;
        }
    }
    if (!has_nl) {
        int ch;
        while ((ch = getchar()) != '\n' && ch != EOF) {}
    }
    return 1;
}

int ParseNumber(const char *text, int *number) {
    char *end;
    errno = 0;
    long value = strtol(text, &end, 10);
    if (end == text || errno == ERANGE || value < INT_MIN || value > INT_MAX)
        return 0;
    while (*end == ' ' || *end == '\t' || *end == '\r' || *end == '\n')
        end++;
    if (*end != '\0') return 0;
    *number = (int)value;
    return 1;
}

void ViewDatabase(struct Record **index, int loaded, const char *title) {
    int page = 0;
    int maxPage = (loaded + PAGE - 1) / PAGE;
    char buf[64];

    printf("\n%s\n", title);
    if (loaded == 0) {
        printf("База данных пуста\n");
        return;
    }

    while (1) {
        int end = (page + 1) * PAGE;
        if (end > loaded) end = loaded;
        printf("\n--- страница %d из %d (записи %d-%d) ---\n",
               page + 1, maxPage, page * PAGE + 1, end);
        PrintPage(index, loaded, page * PAGE);
        printf("\n[n] дальше  [p] назад  [g] перейти  [q] меню: ");
        if (!ReadLine(buf, sizeof(buf))) return;
        int pos = 0;
        while (buf[pos] == ' ' || buf[pos] == '\t') pos++;
        char ch = buf[pos];

        if (ch == 'q' || ch == 'Q') {
            return;
        } else if (ch == 'n' || ch == 'N' || ch == '\n' || ch == '\r') {
            if (page + 1 < maxPage) page++;
            else printf("Последняя страница\n");
        } else if (ch == 'p' || ch == 'P') {
            if (page > 0) page--;
            else printf("Первая страница\n");
        } else if (ch == 'g' || ch == 'G') {
            int num;
            printf("Введите номер страницы (1-%d): ", maxPage);
            if (!ReadLine(buf, sizeof(buf))) return;
            if (ParseNumber(buf, &num) && num >= 1 && num <= maxPage)
                page = num - 1;
            else
                printf("Неверный номер страницы\n");
        }
    }
}

void ViewSearchQueue(const struct SearchQueue *q) {
    int page = 0;
    int maxPage;
    char buf[64];

    if (q->size == 0) {
        printf("Очередь пуста.\n");
        return;
    }

    maxPage = (q->size + PAGE - 1) / PAGE;
    while (1) {
        struct SearchNode *p = q->head;
        for (int i = 0; i < page * PAGE && p != NULL; i++)
            p = p->next;

        int end = (page + 1) * PAGE;
        if (end > q->size) end = q->size;

        printf("\n--- очередь: страница %d из %d (записи %d-%d из %d) ---\n",
               page + 1, maxPage, page * PAGE + 1, end, q->size);
        PrintHeader();
        for (int k = 0; k < PAGE && p != NULL; k++) {
            PrintRecord(p->data, page * PAGE + k + 1);
            p = p->next;
        }

        printf("\n[n] дальше  [p] назад  [g] перейти  [q] меню: ");
        if (!ReadLine(buf, sizeof(buf))) return;
        int pos = 0;
        while (buf[pos] == ' ' || buf[pos] == '\t') pos++;
        char ch = buf[pos];

        if (ch == 'q' || ch == 'Q') {
            return;
        } else if (ch == 'n' || ch == 'N' || ch == '\n' || ch == '\r') {
            if (page + 1 < maxPage) page++;
            else printf("Последняя страница\n");
        } else if (ch == 'p' || ch == 'P') {
            if (page > 0) page--;
            else printf("Первая страница\n");
        } else if (ch == 'g' || ch == 'G') {
            int num;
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
    int num;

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

        int start = ((num - 1) / PAGE) * PAGE;
        int end = start + PAGE;
        if (end > loaded) end = loaded;
        printf("\n--- записи %d .. %d (запрошена %d) ---\n", start + 1, end, num);
        PrintPage(index, loaded, start);
    }
}


void freeTree(Vertex *p) {
    if (p == NULL) return;
    freeTree(p->left);
    freeTree(p->right);
    ClearSearchQueue(&p->records);
    free(p);
}

Vertex *FindOrAddVertex(Vertex **root, struct Record *record, Vertex **V, int *n) {
    Vertex **p = root;
    int D = record->sum;
    while (*p != NULL) {
        if (D == (*p)->data) return *p;
        p = D < (*p)->data ? &(*p)->left : &(*p)->right;
    }
    *p = (Vertex *)malloc(sizeof(Vertex));
    if (*p == NULL) return NULL;
    (*p)->data = D;
    (*p)->w = 0;
    InitSearchQueue(&(*p)->records);
    (*p)->left = (*p)->right = NULL;
    V[(*n)++] = *p;
    return *p;
}

void addSDP(Vertex **root, Vertex *v) {
    Vertex **p = root;
    while (*p != NULL)
        p = v->data < (*p)->data ? &(*p)->left : &(*p)->right;
    v->left = v->right = NULL;
    *p = v;
}

int BuildA1(const struct SearchQueue *q, Vertex **root) {
    Vertex **V = malloc((size_t)q->size * sizeof(*V)), *v;
    int n = 0, i, j;
    if (V == NULL) return 0;

    for (struct SearchNode *p = q->head; p != NULL; p = p->next) {
        v = FindOrAddVertex(root, p->data, V, &n);
        if (v == NULL || !EnqueueSearch(&v->records, p->data)) {
            free(V);
            return 0;
        }
        v->w++;
    }

    for (i = 1; i < n; i++) {
        v = V[i];
        for (j = i - 1; j >= 0 && V[j]->w < v->w; j--)
            V[j + 1] = V[j];
        V[j + 1] = v;
    }

    printf("\nВершины в порядке убывания веса (ключ:вес): ");
    for (i = 0; i < n; i++)
        printf("%d:%d ", V[i]->data, V[i]->w);
    printf("\n");

    *root = NULL;
    for (i = 0; i < n; i++)
        addSDP(root, V[i]);
    free(V);
    return 1;
}

int TreeSize(Vertex *p) {
    if (p == NULL) return 0;
    return 1 + TreeSize(p->left) + TreeSize(p->right);
}

int TreeHeight(Vertex *p) {
    int hl, hr;
    if (p == NULL) return 0;
    hl = TreeHeight(p->left);
    hr = TreeHeight(p->right);
    return (hl > hr ? hl : hr) + 1;
}

long TreeChecksum(Vertex *p) {
    if (p == NULL) return 0;
    return (long)p->data + TreeChecksum(p->left) + TreeChecksum(p->right);
}

long TreePathSum(Vertex *p, int level) {
    if (p == NULL) return 0;
    return (long)level + TreePathSum(p->left, level + 1) + TreePathSum(p->right, level + 1);
}

long TreeWeightedPathSum(Vertex *p, int level) {
    if (p == NULL) return 0;
    return (long)p->w * level + TreeWeightedPathSum(p->left, level + 1) +
           TreeWeightedPathSum(p->right, level + 1);
}

int CheckSDP(Vertex *p, int *ok) {
    if (p == NULL) return 0;
    if (p->left != NULL && p->left->data >= p->data) *ok = 0;
    if (p->right != NULL && p->right->data <= p->data) *ok = 0;
    if (p->w != p->records.size) *ok = 0;
    return p->w + CheckSDP(p->left, ok) + CheckSDP(p->right, ok);
}

void PrintTreeStats(Vertex *root, int totalRecords) {
    int n = TreeSize(root);
    int ok = 1;
    if (n == 0) {
        printf("Дерево пусто.\n");
        return;
    }
    if (CheckSDP(root, &ok) != totalRecords) ok = 0;
    printf("Размер (число вершин):      %d\n", n);
    printf("Контрольная сумма ключей:   %ld\n", TreeChecksum(root));
    printf("Высота дерева:              %d\n", TreeHeight(root));
    printf("Средняя высота:             %.2f\n",
           (double)TreePathSum(root, 1) / (double)n);
    printf("Средневзвешенная высота:    %.2f\n",
           (double)TreeWeightedPathSum(root, 1) / (double)totalRecords);
    printf("Минимально возможная h:     %d\n",
           (int)ceil(log2((double)n + 1.0)));
    printf("Дерево поиска:              %s\n", ok ? "норма" : "ОШИБКА");
    printf("Записей в дереве:           %d\n", totalRecords);
}

void CollectLKP(Vertex *p, struct Record **arr, int *k) {
    if (p == NULL) return;
    CollectLKP(p->left, arr, k);
    for (struct SearchNode *r = p->records.head; r != NULL; r = r->next) {
        arr[*k] = r->data;
        (*k)++;
    }
    CollectLKP(p->right, arr, k);
}

Vertex *SearchSDP(Vertex *p, int sum, int *comparisons) {
    *comparisons = 0;
    while (p != NULL) {
        (*comparisons)++;
        if (sum == p->data) return p;
        p = sum < p->data ? p->left : p->right;
    }
    return NULL;
}

void SearchByKey(struct Record **index, int loaded, struct SearchQueue *q, Vertex **treeRoot) {
    char buf[64], key_disp[32];
    unsigned char key_cp866[8];
    int comparisons = 0;

    printf("\n=== Быстрый поиск по фамилии (ключ) ===\n");
    printf("Введите первые три буквы фамилии: ");
    if (!ReadLine(buf, sizeof(buf))) return;
    for (int i = 0; buf[i] != '\0'; i++) {
        if (buf[i] == '\r' || buf[i] == '\n') {
            buf[i] = '\0';
            break;
        }
    }

    if (GetFirstThreeLettersCp866(buf, key_cp866, sizeof(key_cp866)) != SKEY) {
        printf("Неверный ввод: нужно не меньше трёх букв фамилии\n");
        return;
    }
    cp866_to_utf8((const char *)key_cp866, SKEY, key_disp, sizeof(key_disp));

    if (*treeRoot != NULL) {
        freeTree(*treeRoot);
        *treeRoot = NULL;
    }

    int pos = BinarySearchIndex(index, loaded, key_cp866, SKEY, q, &comparisons);
    if (pos == -2) {
        fprintf(stderr, "Ошибка памяти\n");
        return;
    }
    if (pos == -1) {
        printf("Записей с ключом фамилии «%s» не найдено (сравнений: %d)\n",
               key_disp, comparisons);
        return;
    }

    printf("\nКлюч «%s»: в очередь помещено %d записей (сравнений: %d)\n",
           key_disp, q->size, comparisons);
    ViewSearchQueue(q);
}

void BuildTreeMenu(const struct SearchQueue *q, Vertex **treeRoot) {
    if (q->size == 0) {
        printf("Сначала выполните поиск по ключу (пункт 4) — дерево строится из очереди.\n");
        return;
    }

    if (*treeRoot != NULL) {
        freeTree(*treeRoot);
        *treeRoot = NULL;
    }

    if (!BuildA1(q, treeRoot)) {
        fprintf(stderr, "Ошибка памяти при построении дерева\n");
        freeTree(*treeRoot);
        *treeRoot = NULL;
        return;
    }

    int vertices = TreeSize(*treeRoot);
    printf("\nДОП (алгоритм A1) построено по сумме вклада из %d записей очереди.\n", q->size);
    if (vertices < q->size) {
        printf("Записей с совпадающей суммой вклада: %d — они хранятся списком в своей вершине,\n"
               "вес вершины равен числу таких записей.\n", q->size - vertices);
    }
    printf("\n");
    PrintTreeStats(*treeRoot, q->size);
}

void ViewTreeMenu(Vertex *treeRoot, int queueSize) {
    if (treeRoot == NULL) {
        printf("Дерево не построено (пункт 5).\n");
        return;
    }

    struct Record **arr = malloc((size_t)queueSize * sizeof(*arr));
    if (arr == NULL) {
        fprintf(stderr, "Ошибка памяти\n");
        return;
    }

    int k = 0;
    CollectLKP(treeRoot, arr, &k);
    ViewDatabase(arr, k, "Обход ДОП слева направо (ключ: сумма вклада):");
    free(arr);
    printf("\n");
    PrintTreeStats(treeRoot, queueSize);
}

void SearchInTreeMenu(Vertex *treeRoot) {
    char buf[64];
    int sum, comparisons = 0;

    if (treeRoot == NULL) {
        printf("Дерево не построено (пункт 5).\n");
        return;
    }

    printf("\n=== Поиск в ДОП по сумме вклада ===\n");
    printf("Введите сумму вклада (0-%u): ", USHRT_MAX);
    if (!ReadLine(buf, sizeof(buf))) return;
    if (!ParseNumber(buf, &sum) || sum < 0 || sum > USHRT_MAX) {
        printf("Неверная сумма вклада\n");
        return;
    }

    Vertex *found = SearchSDP(treeRoot, sum, &comparisons);
    if (found == NULL) {
        printf("Записей с суммой вклада %d не найдено (сравнений: %d)\n",
               sum, comparisons);
        return;
    }

    printf("Найдено записей: %d (сравнений: %d)\n", found->records.size, comparisons);
    ViewSearchQueue(&found->records);
}

void PackFile(const char *filename, const char *packname, int Len[256], char Code[256][64], long total) {
    FILE *f, *g;
    int ch, j, bits = 0;
    unsigned char acc = 0;
    long outBytes = 0;

    f = fopen(filename, "rb");
    g = fopen(packname, "wb");
    if (!f || !g) {
        printf("Не удалось создать упакованный файл %s\n", packname);
        if (f) fclose(f);
        if (g) fclose(g);
        return;
    }
    while ((ch = fgetc(f)) != EOF) {
        for (j = 0; j < Len[ch]; j++) {
            acc = (unsigned char)((acc << 1) | (Code[ch][j] == '1'));
            if (++bits == 8) {
                fputc(acc, g);
                outBytes++;
                acc = 0;
                bits = 0;
            }
        }
    }
    if (bits > 0) {
        fputc((unsigned char)(acc << (8 - bits)), g);
        outBytes++;
    }
    fclose(f);
    fclose(g);

    printf("Упакованная база (файл %s): %ld байт\n", packname, outBytes);
    printf("Коэффициент сжатия:         %.4f (%.2f%% от исходного размера)\n",
           (double)total / (double)outBytes, 100.0 * (double)outBytes / (double)total);
}

void KodShannon(const char *filename, const char *packname) {
    FILE *f;
    long freq[256];
    unsigned char sym[256];
    double P[256];
    double Q[256];
    int Len[256];
    char Code[256][64];
    long total = 0, cum = 0;
    unsigned long long x;
    int ch, i, j, m = 0;
    double H = 0.0, Lcp = 0.0, kraft = 0.0;
    char s_in[2], s_disp[16];

    for (i = 0; i < 256; i++) {
        freq[i] = 0;
        Len[i] = 0;
    }

    f = fopen(filename, "rb");
    if (!f) {
        printf("Не удалось открыть файл %s\n", filename);
        return;
    }
    while ((ch = fgetc(f)) != EOF) {
        freq[ch]++;
        total++;
    }
    fclose(f);

    if (total == 0) {
        printf("Файл пуст.\n");
        return;
    }

    for (i = 0; i < 256; i++) {
        if (freq[i] > 0) {
            for (j = m - 1; j >= 0 && freq[sym[j]] < freq[i]; j--)
                sym[j + 1] = sym[j];
            sym[j + 1] = (unsigned char)i;
            m++;
        }
    }

    for (i = 0; i < m; i++) {
        ch = sym[i];
        P[i] = (double)freq[ch] / (double)total;
        Q[i] = (double)cum / (double)total;
        while (((unsigned long long)freq[ch] << Len[ch]) < (unsigned long long)total)
            Len[ch]++;

        x = (unsigned long long)cum;
        for (j = 0; j < Len[ch]; j++) {
            x <<= 1;
            if (x >= (unsigned long long)total) {
                Code[ch][j] = '1';
                x -= (unsigned long long)total;
            } else {
                Code[ch][j] = '0';
            }
        }
        Code[ch][Len[ch]] = '\0';
        cum += freq[ch];

        H -= P[i] * log2(P[i]);
        Lcp += P[i] * (double)Len[ch];
        kraft += pow(2.0, -(double)Len[ch]);
    }

    printf("\nКод Шеннона (файл %s):\n", filename);
    printf("  -----+------+----------+----------+----+-------------------------\n");
    printf("   Байт| Симв |   P_i    |   Q_i    | Li | Кодовое слово\n");
    printf("  -----+------+----------+----------+----+-------------------------\n");

    for (i = 0; i < m; i++) {
        if (sym[i] >= 32) {
            s_in[0] = (char)sym[i];
            s_in[1] = '\0';
            cp866_to_utf8(s_in, 1, s_disp, sizeof(s_disp));
            if (s_disp[0] == '\0') { s_disp[0] = ' '; s_disp[1] = '\0'; }
        } else {
            s_disp[0] = '.';
            s_disp[1] = '\0';
        }
        printf("   %3u |  ", sym[i]);
        PrintAlignedField(s_disp, 3);
        printf(" | %8.6f | %8.6f | %2d | %s\n", P[i], Q[i], Len[sym[i]], Code[sym[i]]);
    }
    printf("  -----+------+----------+----------+----+-------------------------\n");

    printf("Всего байтов в файле:       %ld\n", total);
    printf("Уникальных символов (n):    %d\n", m);
    printf("Энтропия файла H:           %.4f бит/симв\n", H);
    printf("Средняя длина кода Lср:     %.4f бит/симв\n", Lcp);
    printf("Избыточность (Lср - H):     %.4f бит/симв\n", Lcp - H);
    printf("Сумма Крафта (<= 1):        %.6f (%s)\n",
           kraft, kraft <= 1.0 + 1e-9 ? "выполнено" : "ОШИБКА");
    printf("Проверка H <= Lср < H + 1:  %.4f <= %.4f < %.4f (%s)\n",
           H, Lcp, H + 1.0,
           (Lcp >= H && Lcp < H + 1.0) ? "выполнено" : "ОШИБКА");
    PackFile(filename, packname, Len, Code, total);
}

int main(void) {
    const char *filename = "testBase3.dat";
    const char *packname = "testBase3.pak";
    FILE *f;
    struct Record *base, **idxOrig, **idxSorted;
    struct SearchQueue searchQueue;
    Vertex *treeRoot = NULL;
    int loaded = 0;
    char buf[64];

#ifdef _WIN32
    SetConsoleCP(65001);
    SetConsoleOutputCP(65001);
#endif

    InitSearchQueue(&searchQueue);

    f = fopen(filename, "rb");
    if (!f) {
        printf("Не удалось открыть файл %s\n", filename);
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

    for (int i = 0; i < loaded; i++)
        idxOrig[i] = idxSorted[i] = &base[i];
    QuickSort(idxSorted, 0, loaded - 1);

    printf("Загружено записей: %d\n", loaded);
    while (1) {
        int choice;
        printf("\nМЕНЮ\n");
        printf(" 1 — просмотр исходной базы (порядок файла)\n");
        printf(" 2 — просмотр упорядоченной базы (ФИО + сумма вклада)\n");
        printf(" 3 — переход к строке с заданным номером\n");
        printf(" 4 — поиск по ключу и формирование очереди\n");
        printf(" 5 — построить ДОП (A1) по сумме вклада (из очереди)\n");
        printf(" 6 — просмотр ДОП (обход слева направо)\n");
        printf(" 7 — поиск в ДОП по сумме вклада\n");
        printf(" 8 — кодирование базы данных (код Шеннона)\n");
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
            SearchByKey(idxSorted, loaded, &searchQueue, &treeRoot);
        else if (choice == 5)
            BuildTreeMenu(&searchQueue, &treeRoot);
        else if (choice == 6)
            ViewTreeMenu(treeRoot, searchQueue.size);
        else if (choice == 7)
            SearchInTreeMenu(treeRoot);
        else if (choice == 8)
            KodShannon(filename, packname);
        else
            printf("Нет такого пункта\n");
    }

    freeTree(treeRoot);
    ClearSearchQueue(&searchQueue);
    free(idxOrig);
    free(idxSorted);
    free(base);
    return 0;
}
