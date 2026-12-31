# What each place takes, and what people there expect

The limits change. `mktg accounts --json` has the ones that hold for sending from this computer, and the page where you post has the last word.

| Place | Text | Pictures and video |
|---|---|---|
| LinkedIn | 3,000 letters, about 200 before "more" | Pictures, video, or a PDF that people swipe through |
| X | 280 letters a post, a link counts as 23 | Up to 4 pictures, or a video |
| Threads | 500 letters | Pictures or video |
| Bluesky | 300 letters | Up to 4 pictures, or a short video |
| Instagram | 2,200 letters, the first line or two show | Always one: a picture, up to 20 slides, or a reel (9:16) |
| TikTok | The video carries it, the text is for search | 9:16 |
| YouTube Shorts | A title of up to 100 letters | 9:16, up to 3 minutes |
| Reddit | Title and as much text as it needs | Depends on the community |

## Delivery files and covers for each place

Make the picture in the shape each place wants first. `mktg media encode` keeps the shape it is given.

| Place | Video | Cover |
|---|---|---|
| Instagram Reels | `mktg media encode vertical.mp4 instagram.mp4 --preset vertical` | A 9:16 JPEG of at most 8 MB |
| TikTok | `mktg media encode vertical.mp4 tiktok.mp4 --preset vertical` | Note the time of the cover frame for the cover picker |
| YouTube Shorts | `mktg media encode vertical.mp4 shorts.mp4 --preset vertical` | A 9:16 image, recommended 2160x3840 |
| YouTube long-form | `mktg media encode wide.mp4 youtube.mp4 --preset master` | A 16:9 image, recommended 3840x2160 |
| X | `mktg media encode clip.mp4 x.mp4 --preset x` | Not needed |
| LinkedIn | `mktg media encode clip.mp4 linkedin.mp4 --preset linkedin`, or `--preset vertical` for a vertical clip | Not needed |

Cover frames from FFmpeg, where `2.5` is the second to take and the video is 1080x1920:

```sh
ffmpeg -ss 2.5 -i vertical.mp4 -frames:v 1 -q:v 2 instagram-cover.jpg
ffmpeg -ss 2.5 -i vertical.mp4 -frames:v 1 -vf scale=2160:3840 shorts-thumbnail.jpg
```

Then run `mktg media check <file> --platform x`, `linkedin` or `vertical` on each video.

## LinkedIn

People read it at work, between two other things. They like to see how somebody decided something, with the price of it. PDF slides suit steps: one thought on each, large enough for a phone. A link may stand in the post. When you want them to stay, say it all in the post and put the link in the first answer.

## X, Threads, Bluesky

Short, and like talking. X is fastest and forgives an unfinished thought. Threads is more of a conversation. On Bluesky people open links and dislike anything that smells of advertising. A picture of the real thing beats a card with a quote on it.

## Instagram

The first slide or the first second decides. Write the text of each slide and say what is in the picture: `1: the two jars. "Same beans. One is undrinkable."` Six to ten slides are enough. The caption adds what the pictures cannot show. Two or three tags that name the topic, or none.

## TikTok, reels and Shorts

Write a script: what is seen, what is said, what stands on the screen. The result first, how it was made after that. Speak as you would to one person. Many watch without sound, so the words stand on the screen too. 15 to 45 seconds for one thought. The rights to the music must cover a business account.

> **0 to 2 s** Two glasses side by side, one clear, one cloudy. *Says:* "Same beans, same water. This one went down the sink."
> **2 to 20 s** Weighs the coffee, pours. *On screen:* 80 g for 1 litre. *Says why.*
> **20 to 28 s** Drinks, nods. Ends there.

## Reddit

Read the rules of the community and its ten best posts first. Say in the second sentence that it is your company. The title says what is in the post. Give the whole answer, also what did not work, and stay for the questions. When you have never written there, answer other people for a few weeks before your first post. That is the owner's to do, from their own account.

## Example: one article, three posts

Harbor Coffee is made up. The source is its article about the cold brew ratio.

**Kept:** the lost batch (paragraph 6), the change for a light roast (paragraph 9), what a litre costs at home (the table).
**Dropped:** "what cold brew is", which every page says, and "our customers love it", which has no source.

> **LinkedIn**, by the owner
> We poured 40 litres of cold brew down the sink in our first week.
>
> We had scaled up the recipe for one jar by forty, and never tasted it halfway. In a big barrel the coffee sits deeper, so it draws longer.
>
> Now somebody tastes it after 12 hours, writes the time on the barrel, and that is the whole system.
>
> *(from: paragraph 6. Picture: the barrel with the note on it)*

> **X**
> Light roast in cold brew: use 90 g for a litre instead of 80, and give it 18 hours. With the usual recipe it tastes like tea.
>
> *(from: paragraph 9)*

> **Instagram**, 5 slides
> 1: a glass. "What does this cost at home?" 2: the beans on the scale. 3: the sum. 4: the same glass on our menu, with its price. 5: "The other half is Dana, who made it." Caption: how we counted.
>
> *(from: the table. Needed: the price on the menu today)*

They have nothing in common but the source. Whoever sees all three learned three things.
