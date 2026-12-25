// The page and its hit regions come from one layout. The container never
// executes JavaScript, fetches remote resources or opens links by itself.
#include "page_linux.h"
#include <litehtml/litehtml.h>
#include <pango/pangocairo.h>
#include <algorithm>
#include <cmath>
#include <cstring>
#include <map>

namespace {
using namespace litehtml;

const char defaults[] = R"css(
html, body, main, article, section, nav, header, footer, aside, div, p, h1, h2, h3,
h4, h5, h6, form, figure, figcaption, pre, blockquote, ul, ol, li, hr { display:block }
head, script, style, template, noscript, title, [hidden] { display:none }
body { margin:8px; color:black; font:16px sans-serif }
h1, h2, h3, h4, h5, h6, b, strong { font-weight:bold }
h1 { font-size:2em; margin:0.67em 0 }
h2 { font-size:1.5em; margin:0.83em 0 }
h3 { font-size:1.17em; margin:1em 0 }
p, ul, ol, pre { margin:1em 0 }
a { color:#005ab3; text-decoration:underline }
button, input { display:inline-block; padding:3px 8px; background:#e8e8e8 }
i, em { font-style:italic }
pre, code { font-family:monospace; white-space:pre-wrap }
li { display:list-item }
ul, ol { padding-left:32px }
img { display:inline-block }
br { display:inline }
)css";

struct Canvas final : document_container {
    cairo_t *cr;
    int width, height;
    PangoLayout *layout;
    Canvas(cairo_t *c, int w, int h) : cr(c), width(w), height(h), layout(pango_cairo_create_layout(cr)) {}
    ~Canvas() { g_object_unref(layout); }
    void ink(web_color color) {
        cairo_set_source_rgba(cr, color.red / 255., color.green / 255., color.blue / 255., color.alpha / 255.);
    }
    void rectangle(position b, int r = 0) {
        r = std::max(0, std::min(r, std::min(b.width, b.height) / 2));
        if (!r) { cairo_rectangle(cr, b.x, b.y, b.width, b.height); return; }
        cairo_new_sub_path(cr);
        cairo_arc(cr, b.right()-r, b.top()+r, r, -M_PI/2, 0);
        cairo_arc(cr, b.right()-r, b.bottom()-r, r, 0, M_PI/2);
        cairo_arc(cr, b.left()+r, b.bottom()-r, r, M_PI/2, M_PI);
        cairo_arc(cr, b.left()+r, b.top()+r, r, M_PI, 3*M_PI/2);
        cairo_close_path(cr);
    }
    uint_ptr create_font(const char *face, int size, int weight, font_style italic, unsigned int, font_metrics *fm) override {
        auto *f = pango_font_description_new();
        std::string family = face ? face : "";
        if (family.empty() || family == "system-ui") family = "sans-serif";
        pango_font_description_set_family(f, family.c_str());
        pango_font_description_set_absolute_size(f, std::clamp(size, 1, 512) * PANGO_SCALE);
        pango_font_description_set_weight(f, (PangoWeight)std::clamp(weight, 100, 1000));
        if (italic == fontStyleItalic) pango_font_description_set_style(f, PANGO_STYLE_ITALIC);
        if (fm) {
            auto *metrics = pango_context_get_metrics(pango_layout_get_context(layout), f, nullptr);
            fm->ascent = PANGO_PIXELS_CEIL(pango_font_metrics_get_ascent(metrics));
            fm->descent = PANGO_PIXELS_CEIL(pango_font_metrics_get_descent(metrics));
            fm->height = fm->ascent + fm->descent;
            fm->x_height = size / 2;
            fm->draw_spaces = true;
            pango_font_metrics_unref(metrics);
        }
        return reinterpret_cast<uint_ptr>(f);
    }
    void delete_font(uint_ptr font) override { pango_font_description_free(reinterpret_cast<PangoFontDescription*>(font)); }
    int text_width(const char *s, uint_ptr font) override {
        pango_layout_set_font_description(layout, reinterpret_cast<PangoFontDescription*>(font));
        pango_layout_set_text(layout, s, -1);
        int w;
        pango_layout_get_pixel_size(layout, &w, nullptr);
        return w;
    }
    void draw_text(uint_ptr, const char *s, uint_ptr font, web_color color, const position& pos) override {
        text_width(s, font);
        ink(color);
        cairo_move_to(cr, pos.x, pos.y);
        pango_cairo_show_layout(cr, layout);
    }
    void draw_list_marker(uint_ptr, const list_marker& m) override {
        ink(m.color); rectangle(m.pos); cairo_fill(cr);
    }
    void draw_background(uint_ptr, const background_paint& bg) override {
        if (bg.color.alpha) {
            ink(bg.color); rectangle(bg.clip_box, bg.border_radius.top_left_x); cairo_fill(cr);
        }
    }
    void draw_borders(uint_ptr, const borders& bs, const position& p, bool) override {
        auto part = [&](border b, position box) {
            if (b.width > 0 && b.color.alpha) { ink(b.color); rectangle(box); cairo_fill(cr); }
        };
        part(bs.top, {p.x, p.y, p.width, bs.top.width});
        part(bs.bottom, {p.x, p.bottom() - bs.bottom.width, p.width, bs.bottom.width});
        part(bs.left, {p.x, p.y, bs.left.width, p.height});
        part(bs.right, {p.right() - bs.right.width, p.y, bs.right.width, p.height});
    }
    int pt_to_px(int pt) const override { return (int)std::round(pt * 96. / 72.); }
    int get_default_font_size() const override { return 16; }
    const char *get_default_font_name() const override { return "sans-serif"; }
    void set_clip(const position& pos, const border_radiuses& rad, bool x, bool y) override {
        cairo_save(cr);
        rectangle({x ? pos.x : 0, y ? pos.y : 0, x ? pos.width : width, y ? pos.height : height}, rad.top_left_x);
        cairo_clip(cr);
    }
    void del_clip() override { cairo_restore(cr); }
    void get_client_rect(position& client) const override { client = {0, 0, width, height}; }
    void get_media_features(media_features& m) const override {
        m.type = media_type_screen;
        m.width = m.device_width = width;
        m.height = m.device_height = height;
        m.color = 8;
        m.resolution = 96;
    }
    void transform_text(tstring& text, text_transform tt) override {
        if (tt == text_transform_uppercase || tt == text_transform_lowercase) {
            auto *changed = tt == text_transform_uppercase ? g_utf8_strup(text.c_str(), -1) : g_utf8_strdown(text.c_str(), -1);
            if (changed) { text = changed; g_free(changed); }
        }
    }
    void get_language(tstring& language, tstring& culture) const override { language = "en"; culture = "US"; }
    std::shared_ptr<element> create_element(const char*, const string_map&, const document::ptr&) override { return nullptr; }
    void get_image_size(const char*, const char*, size& s) override { s.width = s.height = 0; }
    void load_image(const char*, const char*, bool) override {}
    void set_caption(const char*) override {}
    void set_base_url(const char*) override {}
    void set_cursor(const char*) override {}
    void link(const document::ptr&, const element::ptr&) override {}
    void on_anchor_click(const char*, const element::ptr&) override {}
    void import_css(tstring&, const tstring&, tstring&) override {}
};

template<size_t N> void copy_text(char (&out)[N], const char *value) {
    g_strlcpy(out, value ? value : "", N);
    const gchar *end = nullptr;
    if (!g_utf8_validate(out, -1, &end)) out[end - out] = 0;
}

struct Targets {
    std::map<std::string, unsigned> index;
    double scale, top;
    MadeElem *parts;
    uint32_t count = 0;

    void collect(const element::ptr& node, unsigned depth = 0) {
        if (!node || depth > 100 || count >= MADE_MAX_ELEMS) return;
        const char *tag = node->get_tagName();
        std::string name = tag ? tag : "";
        const char *kind = nullptr;
        if (name.size() == 2 && name[0] == 'h' && name[1] >= '1' && name[1] <= '6') kind = "Heading";
        else if (name == "p" || name == "li" || name == "blockquote" || name == "figcaption") kind = "Text";
        else if (name == "a") kind = "Link";
        else if (name == "button") kind = "Button";
        else if (name == "img") kind = "Picture";
        else if (name == "input" || name == "textarea") kind = "Field";
        if (kind) {
            unsigned nth = index[name]++;
            auto p = node->get_placement();
            if (p.width > 0 && p.height > 0) {
                auto& el = parts[count++];
                tstring text;
                node->get_text(text);
                copy_text(el.selector, tag);
                copy_text(el.kind, kind);
                copy_text(el.text, text.empty() ? node->get_attr("alt") : text.c_str());
                copy_text(el.href, name == "a" ? node->get_attr("href") : "");
                el.nth = nth;
                el.x = p.x * scale;
                el.y = p.y * scale - top;
                el.w = p.width * scale;
                el.h = p.height * scale;
            }
        }
        for (size_t i = 0; i < node->get_children_count() && count < MADE_MAX_ELEMS; ++i)
            collect(node->get_child((int)i), depth + 1);
    }
};
}

extern "C" uint32_t studio_page_draw(cairo_t *cr, const char *html, double width, double height,
                                     double zoom, double *scroll, MadeElem *elements) {
    if (!html || !*html || width < 1 || height < 1) return 0;
    zoom = std::clamp(zoom, 0.1, 3.0);
    int w = (int)std::ceil(width / zoom), h = (int)std::ceil(height / zoom);
    cairo_save(cr);
    cairo_set_source_rgb(cr, 1, 1, 1);
    cairo_paint(cr);
    cairo_scale(cr, zoom, zoom);
    uint32_t count = 0;
    try {
        context ctx;
        ctx.load_master_stylesheet(defaults);
        Canvas c(cr, w, h);
        auto doc = document::createFromUTF8(html, &c, &ctx);
        if (doc && doc->root()) {
            doc->render(w);
            *scroll = std::clamp(*scroll, 0., std::max(0., (doc->height() - h) * zoom));
            int offset = (int)std::round(*scroll / zoom);
            position clip(0, 0, w, h);
            doc->draw(reinterpret_cast<uint_ptr>(cr), 0, -offset, &clip);
            Targets targets{{}, zoom, offset * zoom, elements};
            targets.collect(doc->root());
            count = targets.count;
        }
    } catch (const std::exception&) {
        // Do not let a malformed document unwind through the C ABI.
        count = 0;
    }
    cairo_restore(cr);
    return count;
}
