#define _CRT_SECURE_NO_WARNINGS
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#ifdef _WIN32
#include <windows.h>
#endif

#define N 4000
#define PAGE 20
#define KEYLEN 3

typedef struct {
    char fio[30];
    unsigned short sum;
    char date[10];
    char lawyer[22];
} Record;

typedef struct QNode {
    Record *rec;
    struct QNode *next;
} QNode;

typedef struct {
    QNode *head, *tail;
    int size;
} Queue;

typedef struct Vertex {
    unsigned short key;
    Queue list;
    struct Vertex *left, *right;
} Vertex;

static int stop_flag;
static int shown;

static void put866(const char *s, int n)
{
    int i;
    for (i = 0; i < n; i++) {
        unsigned u = (unsigned char)s[i];
        if (u < 0x80) {
            putchar(u ? (int)u : ' ');
            continue;
        }
        if (u <= 0xAF) u = u - 0x80 + 0x410;
        else if (u >= 0xE0 && u <= 0xEF) u = u - 0xE0 + 0x440;
        else if (u == 0xF0) u = 0x401;
        else if (u == 0xF1) u = 0x451;
        else {
            putchar('?');
            continue;
        }
        putchar((int)(0xC0 | (u >> 6)));
        putchar((int)(0x80 | (u & 0x3F)));
    }
}

static int to866(const char *s, char *out, int max)
{
    const unsigned char *p = (const unsigned char *)s;
    int n = 0;
    while (*p && *p != '\n' && *p != '\r' && n < max) {
        unsigned u = *p++;
        if ((u == 0xD0 || u == 0xD1) && (*p & 0xC0) == 0x80) {
            u = ((u & 0x1F) << 6) | (*p++ & 0x3F);
            if (u >= 0x410 && u < 0x440) u = u - 0x410 + 0x80;
            else if (u >= 0x440 && u < 0x450) u = u - 0x440 + 0xE0;
            else if (u == 0x401) u = 0xF0;
            else if (u == 0x451) u = 0xF1;
            else u = '?';
        }
        out[n++] = (char)u;
    }
    return n;
}

static char upper866(char c)
{
    unsigned u = (unsigned char)c;
    if (u >= 0xA0 && u <= 0xAF) return (char)(u - 0x20);
    if (u >= 0xE0 && u <= 0xEF) return (char)(u - 0x50);
    if (u == 0xF1) return (char)0xF0;
    return c;
}

static char lower866(char c)
{
    unsigned u = (unsigned char)c;
    if (u >= 0x80 && u <= 0x8F) return (char)(u + 0x20);
    if (u >= 0x90 && u <= 0x9F) return (char)(u + 0x50);
    if (u == 0xF0) return (char)0xF1;
    return c;
}

static int cmp_bytes(const char *a, const char *b, int n)
{
    int i;
    for (i = 0; i < n; i++)
        if (a[i] != b[i]) return (unsigned char)a[i] - (unsigned char)b[i];
    return 0;
}

static int cmp_record(const Record *a, const Record *b)
{
    int c = cmp_bytes(a->fio, b->fio, sizeof a->fio);
    return c ? c : (int)a->sum - (int)b->sum;
}

static void quick_sort(Record **a, int l, int r)
{
    while (l < r) {
        Record *x = a[l + (r - l) / 2], *t;
        int i = l, j = r;
        while (i <= j) {
            while (cmp_record(a[i], x) < 0) i++;
            while (cmp_record(a[j], x) > 0) j--;
            if (i <= j) {
                t = a[i];
                a[i] = a[j];
                a[j] = t;
                i++;
                j--;
            }
        }
        if (j - l < r - i) {
            quick_sort(a, l, j);
            l = i;
        } else {
            quick_sort(a, i, r);
            r = j;
        }
    }
}

static int bin_search(Record **a, int n, const char *key)
{
    int l = 0, r = n - 1, m;
    while (l < r) {
        m = l + (r - l) / 2;
        if (cmp_bytes(a[m]->fio, key, KEYLEN) < 0) l = m + 1;
        else r = m;
    }
    return n > 0 && cmp_bytes(a[l]->fio, key, KEYLEN) == 0 ? l : -1;
}

static void read_line(char *buf, int size)
{
    if (!fgets(buf, size, stdin)) {
        buf[0] = 'q';
        buf[1] = 0;
    }
}

static void print_header(void)
{
    printf("  №   ФИО вкладчика                  Сумма  Дата       ФИО адвоката\n");
}

static void print_record(int num, const Record *r)
{
    printf("%4d  ", num);
    put866(r->fio, sizeof r->fio);
    printf(" %5u  ", r->sum);
    put866(r->date, sizeof r->date);
    printf(" ");
    put866(r->lawyer, sizeof r->lawyer);
    printf("\n");
}

static void begin_view(void)
{
    stop_flag = 0;
    shown = 0;
    print_header();
}

static void show(const Record *r, int total)
{
    char buf[16];
    if (stop_flag) return;
    print_record(++shown, r);
    if (shown % PAGE == 0 && shown < total) {
        printf("-- Enter: следующая страница, q: выход -- ");
        read_line(buf, sizeof buf);
        if (buf[0] == 'q' || buf[0] == 'Q') stop_flag = 1;
        else print_header();
    }
}

static void view_base(const Record *base, Record **idx, int n)
{
    int i;
    begin_view();
    for (i = 0; i < n && !stop_flag; i++) show(idx ? idx[i] : &base[i], n);
}

static void queue_push(Queue *q, Record *r)
{
    QNode *p = (QNode *)malloc(sizeof *p);
    if (!p) exit(1);
    p->rec = r;
    p->next = NULL;
    if (q->tail) q->tail->next = p;
    else q->head = p;
    q->tail = p;
    q->size++;
}

static void queue_free(Queue *q)
{
    QNode *p;
    while (q->head) {
        p = q->head;
        q->head = p->next;
        free(p);
    }
    q->tail = NULL;
    q->size = 0;
}

static void view_queue(const Queue *q)
{
    QNode *p;
    begin_view();
    for (p = q->head; p && !stop_flag; p = p->next) show(p->rec, q->size);
}

static Vertex *tree_build(const Queue *q, Vertex **pool, int *count)
{
    Vertex *v = (Vertex *)calloc(q->size ? q->size : 1, sizeof *v), **order, *root = NULL, **pp, *x;
    QNode *p;
    int n = 0, i, j;
    if (!v) exit(1);
    for (p = q->head; p; p = p->next) {
        pp = &root;
        while (*pp && (*pp)->key != p->rec->sum)
            pp = p->rec->sum < (*pp)->key ? &(*pp)->left : &(*pp)->right;
        if (!*pp) {
            *pp = &v[n++];
            (*pp)->key = p->rec->sum;
        }
        queue_push(&(*pp)->list, p->rec);
    }
    order = (Vertex **)malloc((n ? n : 1) * sizeof *order);
    if (!order) exit(1);
    for (i = 0; i < n; i++) {
        x = &v[i];
        x->left = x->right = NULL;
        for (j = i - 1; j >= 0 && order[j]->list.size < x->list.size; j--) order[j + 1] = order[j];
        order[j + 1] = x;
    }
    root = NULL;
    for (i = 0; i < n; i++) {
        pp = &root;
        while (*pp) pp = order[i]->key < (*pp)->key ? &(*pp)->left : &(*pp)->right;
        *pp = order[i];
    }
    free(order);
    *pool = v;
    *count = n;
    return root;
}

static void tree_free(Vertex *pool, int count)
{
    int i;
    for (i = 0; i < count; i++) queue_free(&pool[i].list);
    free(pool);
}

static void tree_walk(const Vertex *t, int total)
{
    QNode *p;
    if (!t || stop_flag) return;
    tree_walk(t->left, total);
    for (p = t->list.head; p && !stop_flag; p = p->next) show(p->rec, total);
    tree_walk(t->right, total);
}

static int tree_height(const Vertex *t)
{
    int l, r;
    if (!t) return 0;
    l = tree_height(t->left);
    r = tree_height(t->right);
    return 1 + (l > r ? l : r);
}

static long tree_weighted_path(const Vertex *t, int level)
{
    if (!t) return 0;
    return (long)t->list.size * level + tree_weighted_path(t->left, level + 1) + tree_weighted_path(t->right, level + 1);
}

static const Vertex *tree_find(const Vertex *t, unsigned key)
{
    while (t && t->key != key) t = key < t->key ? t->left : t->right;
    return t;
}

static void tree_menu(const Vertex *root, int vertices, int records)
{
    char buf[64];
    const Vertex *v;
    QNode *p;
    long key;
    printf("\nДерево оптимального поиска (A1), ключ - сумма вклада, обход слева направо:\n");
    begin_view();
    tree_walk(root, records);
    printf("\nВершин: %d, записей: %d, высота: %d, средневзвешенная высота: %.3f\n",
           vertices, records, tree_height(root),
           records ? (double)tree_weighted_path(root, 1) / records : 0.0);
    for (;;) {
        printf("\nСумма вклада для поиска в дереве (Enter - назад): ");
        read_line(buf, sizeof buf);
        if (buf[0] == '\n' || buf[0] == 'q' || buf[0] == 'Q' || buf[0] == 0) return;
        key = strtol(buf, NULL, 10);
        v = key >= 0 && key <= 65535 ? tree_find(root, (unsigned)key) : NULL;
        if (!v) {
            printf("Записей с суммой %ld нет\n", key);
            continue;
        }
        print_header();
        for (key = 0, p = v->list.head; p; p = p->next) print_record((int)++key, p->rec);
    }
}

static void search_menu(Record **idx, int n)
{
    char buf[64], key[KEYLEN];
    Queue q = {NULL, NULL, 0};
    Vertex *pool, *root;
    int i, pos, vertices;
    printf("Первые 3 буквы фамилии вкладчика: ");
    read_line(buf, sizeof buf);
    if (to866(buf, key, KEYLEN) < KEYLEN) {
        printf("Нужно ввести 3 буквы\n");
        return;
    }
    key[0] = upper866(key[0]);
    for (i = 1; i < KEYLEN; i++) key[i] = lower866(key[i]);
    pos = bin_search(idx, n, key);
    if (pos < 0) {
        printf("Записи не найдены\n");
        return;
    }
    for (i = pos; i < n && cmp_bytes(idx[i]->fio, key, KEYLEN) == 0; i++) queue_push(&q, idx[i]);
    printf("\nНайдено записей: %d (позиции %d-%d в отсортированной базе)\n", q.size, pos + 1, i);
    view_queue(&q);
    root = tree_build(&q, &pool, &vertices);
    tree_menu(root, vertices, q.size);
    tree_free(pool, vertices);
    queue_free(&q);
}

static void print_symbol(int c)
{
    char ch = (char)c;
    if ((c >= 0x21 && c < 0x7F) || (c >= 0x80 && c <= 0xAF) || (c >= 0xE0 && c <= 0xF1)) {
        printf("'");
        put866(&ch, 1);
        printf("'");
    } else if (c == ' ') {
        printf("' '");
    } else {
        printf("   ");
    }
}

static void shannon(const Record *base, int n, const char *outname)
{
    const unsigned char *data = (const unsigned char *)base;
    long total = (long)n * (long)sizeof(Record), cnt[256] = {0}, i, cum = 0, outbytes = 0;
    unsigned long long x;
    int sym[256], len[256], m = 0, c, j, k, b, bits = 0;
    char code[256][40], buf[16];
    double p, entropy = 0, avg = 0;
    unsigned char acc = 0;
    FILE *f;
    for (i = 0; i < total; i++) cnt[data[i]]++;
    for (c = 0; c < 256; c++) {
        if (!cnt[c]) continue;
        for (j = m - 1; j >= 0 && cnt[sym[j]] < cnt[c]; j--) sym[j + 1] = sym[j];
        sym[j + 1] = c;
        m++;
    }
    for (k = 0; k < m; k++) {
        c = sym[k];
        for (len[c] = 0; (unsigned long long)cnt[c] << len[c] < (unsigned long long)total; len[c]++);
        for (x = (unsigned long long)cum, b = 0; b < len[c]; b++) {
            x <<= 1;
            code[c][b] = x >= (unsigned long long)total ? '1' : '0';
            if (x >= (unsigned long long)total) x -= (unsigned long long)total;
        }
        code[c][len[c]] = 0;
        p = (double)cnt[c] / total;
        entropy -= p * log(p) / log(2.0);
        avg += p * len[c];
        cum += cnt[c];
    }
    printf("\nКод Шеннона (символов: %d, всего байт: %ld)\n", m, total);
    stop_flag = 0;
    for (k = 0; k < m && !stop_flag; k++) {
        if (k % PAGE == 0) printf("  №  Код  Симв.  Вероятность  Длина  Кодовое слово\n");
        c = sym[k];
        printf("%3d   %02X  ", k + 1, c);
        print_symbol(c);
        printf("   %.6f   %5d  %s\n", (double)cnt[c] / total, len[c], code[c]);
        if ((k + 1) % PAGE == 0 && k + 1 < m) {
            printf("-- Enter: следующая страница, q: выход -- ");
            read_line(buf, sizeof buf);
            if (buf[0] == 'q' || buf[0] == 'Q') stop_flag = 1;
        }
    }
    printf("\nЭнтропия H = %.5f бит\nСредняя длина кодового слова L = %.5f бит\nИзбыточность L - H = %.5f бит\n",
           entropy, avg, avg - entropy);
    f = fopen(outname, "wb");
    if (!f) {
        printf("Не удалось создать файл %s\n", outname);
        return;
    }
    for (i = 0; i < total; i++) {
        for (b = 0; b < len[data[i]]; b++) {
            acc = (unsigned char)((acc << 1) | (code[data[i]][b] - '0'));
            if (++bits == 8) {
                fputc(acc, f);
                outbytes++;
                bits = 0;
                acc = 0;
            }
        }
    }
    if (bits) {
        fputc(acc << (8 - bits), f);
        outbytes++;
    }
    fclose(f);
    printf("Упакованная база записана в %s: %ld байт из %ld\nКоэффициент сжатия: %.3f (%.2f%% от исходного размера)\n",
           outname, outbytes, total, (double)total / outbytes, 100.0 * outbytes / total);
}

int main(int argc, char *argv[])
{
    const char *name = argc > 1 ? argv[1] : "testBase3.dat";
    Record *base, **idx;
    FILE *f;
    char buf[16];
    int n, i;
#ifdef _WIN32
    SetConsoleOutputCP(65001);
    SetConsoleCP(866);
#endif
    f = fopen(name, "rb");
    if (!f) {
        printf("Не удалось открыть файл %s\n", name);
        return 1;
    }
    base = (Record *)malloc(N * sizeof *base);
    idx = (Record **)malloc(N * sizeof *idx);
    if (!base || !idx) return 1;
    n = (int)fread(base, sizeof *base, N, f);
    fclose(f);
    for (i = 0; i < n; i++) idx[i] = &base[i];
    quick_sort(idx, 0, n - 1);
    printf("Загружено записей: %d\n", n);
    for (;;) {
        printf("\n1 - исходная база\n2 - отсортированная база (ФИО, сумма)\n"
               "3 - поиск по первым 3 буквам фамилии, очередь и дерево\n"
               "4 - кодирование базы кодом Шеннона\n0 - выход\n> ");
        read_line(buf, sizeof buf);
        if (buf[0] == '1') view_base(base, NULL, n);
        else if (buf[0] == '2') view_base(base, idx, n);
        else if (buf[0] == '3') search_menu(idx, n);
        else if (buf[0] == '4') shannon(base, n, "packed.dat");
        else if (buf[0] == '0' || buf[0] == 'q') break;
    }
    free(idx);
    free(base);
    return 0;
}
