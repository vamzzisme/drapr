/**
 * Drapr content script.
 * Detects whether the current page is a fashion product page and extracts the
 * best product image, title, brand, price and a stable product identifier.
 * Strategy, best signal first:
 *   1. JSON-LD (schema.org Product / ItemPage)
 *   2. Microdata (itemtype=schema.org/Product)
 *   3. OpenGraph / Twitter / retailer meta tags
 *   4. DOM heuristics (gallery containers, largest rendered image, srcset)
 */
(() => {
  if (window.__draprContentReady) return;
  window.__draprContentReady = true;

  const BAD_IMAGE = /(sprite|logo|icon|placeholder|loader|spinner|banner|payment|badge|avatar|flag)/i;
  const GALLERY_HINT =
    /(product|pdp|gallery|media|zoom|hero|carousel|image-grid|main-image|thumb)/i;
  const FASHION_HINT =
    /(apparel|clothing|clothes|fashion|dress|shirt|tshirt|t-shirt|top|bottom|jeans|trouser|pant|skirt|jacket|coat|hoodie|sweater|kurta|saree|lehenga|blazer|shorts|shoe|footwear|sneaker|heel|bag|accessor|jewel|earring|necklace|watch|scarf|suit|gown|ethnic|innerwear|activewear)/i;

  /* ------------------------------ utilities ----------------------------- */

  const abs = (url) => {
    if (!url) return null;
    try {
      const clean = String(url).trim().replace(/^\/\//, `${location.protocol}//`);
      const resolved = new URL(clean, location.href);
      return /^https?:$/.test(resolved.protocol) ? resolved.href : null;
    } catch {
      return null;
    }
  };

  const text = (value) =>
    typeof value === "string" ? value.replace(/\s+/g, " ").trim() || null : null;

  const num = (value) => {
    if (value == null) return null;
    const parsed = Number(String(value).replace(/[^0-9.]/g, ""));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };

  const meta = (...selectors) => {
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      const value = el?.getAttribute("content") || el?.getAttribute("value") || el?.textContent;
      const found = text(value);
      if (found) return found;
    }
    return null;
  };

  /** Picks the widest candidate out of a srcset, falling back to src. */
  const fromSrcset = (el) => {
    const srcset = el.getAttribute("srcset") || el.getAttribute("data-srcset");
    if (!srcset) return null;
    let best = null;
    let bestWidth = 0;
    for (const part of srcset.split(",")) {
      const [url, descriptor = ""] = part.trim().split(/\s+/);
      const width = Number((descriptor.match(/(\d+)w/) || [])[1] || 0);
      if (url && width >= bestWidth) {
        best = url;
        bestWidth = width;
      }
    }
    return abs(best);
  };

  const imageUrlOf = (el) =>
    fromSrcset(el) ||
    abs(
      el.getAttribute("data-zoom-image") ||
        el.getAttribute("data-large_image") ||
        el.getAttribute("data-old-hires") ||
        el.getAttribute("data-src") ||
        el.getAttribute("data-original") ||
        el.currentSrc ||
        el.getAttribute("src"),
    );

  /* ------------------------------- JSON-LD ------------------------------ */

  const flatten = (node, out = []) => {
    if (!node) return out;
    if (Array.isArray(node)) {
      node.forEach((child) => flatten(child, out));
      return out;
    }
    if (typeof node === "object") {
      out.push(node);
      if (node["@graph"]) flatten(node["@graph"], out);
      if (node.mainEntity) flatten(node.mainEntity, out);
      if (node.itemListElement) flatten(node.itemListElement, out);
      if (node.item) flatten(node.item, out);
    }
    return out;
  };

  const typeOf = (node) => []
    .concat(node["@type"] || [])
    .map((t) => String(t).toLowerCase());

  function readJsonLd() {
    const nodes = [];
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        flatten(JSON.parse(script.textContent || "null"), nodes);
      } catch {
        /* malformed blocks are common in the wild — skip them */
      }
    }
    const product = nodes.find((node) => typeOf(node).includes("product"));
    if (!product) return null;

    const offers = [].concat(product.offers || [])[0] || {};
    const images = []
      .concat(product.image || [])
      .map((entry) => abs(typeof entry === "string" ? entry : entry?.url))
      .filter(Boolean);

    return {
      title: text(product.name),
      brand: text(typeof product.brand === "string" ? product.brand : product.brand?.name),
      price: num(offers.price ?? offers.lowPrice ?? product.price),
      currency: text(offers.priceCurrency) || null,
      category: text(product.category),
      productId: text(product.sku || product.mpn || product.productID || product["@id"]),
      images,
    };
  }

  /* ------------------------------ microdata ----------------------------- */

  function readMicrodata() {
    const scope = document.querySelector('[itemtype*="schema.org/Product" i]');
    if (!scope) return null;
    const prop = (name) => {
      const el = scope.querySelector(`[itemprop="${name}"]`);
      if (!el) return null;
      return text(el.getAttribute("content") || el.getAttribute("src") || el.textContent);
    };
    return {
      title: prop("name"),
      brand: prop("brand"),
      price: num(prop("price")),
      currency: prop("priceCurrency"),
      category: prop("category"),
      productId: prop("sku") || prop("productID"),
      images: [abs(prop("image"))].filter(Boolean),
    };
  }

  /* ------------------------------ meta tags ----------------------------- */

  function readMeta() {
    const images = [
      'meta[property="og:image:secure_url"]',
      'meta[property="og:image"]',
      'meta[name="twitter:image"]',
      'meta[name="twitter:image:src"]',
      'link[rel="image_src"]',
    ]
      .flatMap((selector) => Array.from(document.querySelectorAll(selector)))
      .map((el) => abs(el.getAttribute("content") || el.getAttribute("href")))
      .filter(Boolean);

    return {
      title:
        meta('meta[property="og:title"]', 'meta[name="twitter:title"]') ||
        text(document.querySelector("h1")?.textContent) ||
        text(document.title),
      brand: meta(
        'meta[property="product:brand"]',
        'meta[property="og:brand"]',
        'meta[name="brand"]',
        'meta[property="og:site_name"]',
      ),
      price: num(
        meta(
          'meta[property="product:price:amount"]',
          'meta[property="og:price:amount"]',
          'meta[itemprop="price"]',
        ),
      ),
      currency: meta(
        'meta[property="product:price:currency"]',
        'meta[property="og:price:currency"]',
      ),
      category: meta('meta[property="product:category"]', 'meta[property="article:section"]'),
      productId: meta(
        'meta[property="product:retailer_item_id"]',
        'meta[property="og:product_id"]',
        'meta[name="product-id"]',
      ),
      images,
      ogType: meta('meta[property="og:type"]'),
    };
  }

  /* --------------------------- DOM heuristics --------------------------- */

  function readDomImages() {
    const scored = [];
    for (const el of document.images) {
      const url = imageUrlOf(el);
      if (!url || BAD_IMAGE.test(url)) continue;
      const rect = el.getBoundingClientRect();
      const width = Math.max(el.naturalWidth || 0, rect.width);
      const height = Math.max(el.naturalHeight || 0, rect.height);
      if (width < 180 || height < 180) continue;

      const ratio = height / width;
      let score = width * height;
      // Fashion PDP shots are portrait; punish wide banners.
      if (ratio > 1.05 && ratio < 2.2) score *= 1.6;
      if (ratio < 0.7) score *= 0.3;
      const context = `${el.className || ""} ${el.closest("[class],[id]")?.className || ""} ${
        el.alt || ""
      }`;
      if (GALLERY_HINT.test(context)) score *= 1.8;
      if (rect.top < window.innerHeight * 1.5) score *= 1.25;
      scored.push({ url, score });
    }
    return scored
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.url)
      .filter((url, index, list) => list.indexOf(url) === index)
      .slice(0, 6);
  }

  /* ------------------------------ identifier ---------------------------- */

  function deriveProductId(explicit) {
    if (explicit) return explicit;
    const path = location.pathname;
    const patterns = [
      /\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i, // Amazon
      /\/p\/([\w-]+)/i, // Myntra / generic
      /\/itm\/(\d+)/i,
      /\/(\d{6,})(?:[/?.]|$)/, // numeric SKU in path
      /[?&](?:pid|productId|itemId|skuId|id)=([\w.-]+)/i,
    ];
    for (const pattern of patterns) {
      const match = (pattern.source.includes("[?&]") ? location.search : path).match(pattern);
      if (match?.[1]) return match[1];
    }
    return null;
  }

  /* ------------------------------- extract ------------------------------ */

  function extract() {
    const jsonLd = readJsonLd();
    const micro = readMicrodata();
    const metaData = readMeta();
    const layers = [jsonLd, micro, metaData].filter(Boolean);
    const pick = (key) => layers.map((layer) => layer[key]).find((value) => value != null) ?? null;

    const images = [
      ...(jsonLd?.images || []),
      ...(micro?.images || []),
      ...(metaData.images || []),
      ...readDomImages(),
    ]
      .filter(Boolean)
      .filter((url, index, list) => list.indexOf(url) === index)
      .slice(0, 8);

    const title = pick("title");
    const category = pick("category");
    const haystack = `${location.href} ${title || ""} ${category || ""} ${
      metaData.brand || ""
    }`.toLowerCase();

    let confidence = 0;
    if (jsonLd) confidence += 0.5;
    else if (micro) confidence += 0.4;
    if (/product/i.test(metaData.ogType || "")) confidence += 0.2;
    if (pick("price")) confidence += 0.15;
    if (images.length) confidence += 0.15;
    if (FASHION_HINT.test(haystack)) confidence += 0.2;
    confidence = Math.min(1, confidence);

    return {
      ok: images.length > 0,
      url: location.href,
      host: location.hostname.replace(/^www\./, ""),
      title,
      brand: pick("brand"),
      price: pick("price"),
      currency: pick("currency"),
      category,
      productId: deriveProductId(pick("productId")),
      image: images[0] || null,
      images,
      isProduct: confidence >= 0.45,
      isFashion: FASHION_HINT.test(haystack),
      confidence: Number(confidence.toFixed(2)),
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "DRAPR_EXTRACT") return undefined;
    try {
      sendResponse(extract());
    } catch (error) {
      sendResponse({ ok: false, error: String(error?.message || error), url: location.href });
    }
    return true;
  });
})();
