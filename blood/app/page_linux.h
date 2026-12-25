// Local, static HTML. Keep the coordinates in logical window points.
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <cairo/cairo.h>

#define MADE_MAX_ELEMS 256u
typedef struct {
    char selector[80], kind[24], text[640], href[1024];
    uint32_t nth;
    double x, y, w, h;
} MadeElem;

#ifdef __cplusplus
extern "C"
#endif
uint32_t studio_page_draw(cairo_t *cr, const char *html, double width, double height,
                          double zoom, double *scroll, MadeElem *elements);
