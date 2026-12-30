const NEWS_FEEDS = {
    international: "https://news.google.com/rss/search?q=forex%20OR%20gold%20OR%20Federal%20Reserve%20OR%20central%20bank&hl=en-US&gl=US&ceid=US:en",
    pakistani: "https://news.google.com/rss/search?q=Pakistan%20stock%20market%20OR%20SBP%20OR%20PSX&hl=en-PK&gl=PK&ceid=PK:en"
};

let newsCache = { international: [], pakistani: [], expiresAt: 0 };

const decodeXml = (value = "") => value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

const getTagValue = (item, tag) => {
    const match = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
    return match ? decodeXml(match[1]) : "";
};

const parseRssItems = (xml, category) => {
    const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)];
    return items.slice(0, 12).map((match, index) => {
        const item = match[1];
        const title = getTagValue(item, "title");
        const link = getTagValue(item, "link");
        const source = getTagValue(item, "source");
        const description = getTagValue(item, "description");
        const pubDate = getTagValue(item, "pubDate");
        const publishedAt = new Date(pubDate);
        return {
            id: `${category}-${index}-${title.slice(0, 32)}`,
            title,
            link: link || null,
            source: source || (category === "pakistani" ? "Pakistani Market News" : "International Market News"),
            category,
            publishedAt: Number.isNaN(publishedAt.getTime()) ? null : publishedAt.toISOString(),
            summary: description || "Open the source for the complete market report."
        };
    }).filter((item) => item.title);
};

export const getMarketNews = async (_req, res) => {
    try {
        if (newsCache.expiresAt > Date.now()) {
            return res.status(200).json({
                success: true,
                news: [...newsCache.international, ...newsCache.pakistani].sort((a, b) =>
                    new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()
                ),
                cached: true
            });
        }

        const entries = await Promise.allSettled(
            Object.entries(NEWS_FEEDS).map(async ([category, url]) => {
                const response = await fetch(url, { headers: { Accept: "application/rss+xml, application/xml, text/xml" } });
                if (!response.ok) throw new Error(`Market news feed returned ${response.status}.`);
                return [category, parseRssItems(await response.text(), category)];
            })
        );

        const nextCache = { international: [], pakistani: [], expiresAt: Date.now() + 5 * 60 * 1000 };
        entries.forEach((result) => {
            if (result.status === "fulfilled") {
                const [category, items] = result.value;
                nextCache[category] = items;
            }
        });

        if (!nextCache.international.length && !nextCache.pakistani.length) {
            throw new Error("No live market news feeds were available.");
        }

        newsCache = nextCache;
        const news = [...newsCache.international, ...newsCache.pakistani].sort((a, b) =>
            new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()
        );
        return res.status(200).json({ success: true, news, cached: false });
    } catch (error) {
        console.error("Unable to load live market news:", error.message);
        return res.status(502).json({
            success: false,
            message: "Live market news could not be loaded."
        });
    }
};
