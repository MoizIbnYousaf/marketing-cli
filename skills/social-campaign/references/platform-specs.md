# What each place takes, and what people there expect

The limits change. `mktg accounts --json` has the ones that hold for sending from this computer. `mktg accounts limits --json` has the sourced upload, schedule, caption, and rate facts, each with its official page and a last-verified day. `mktg accounts ready <place> --json` answers whether this place can take the post now. The page where you post has the last word.

A YouTube channel has a daily upload cap across Studio, the app, and the API. YouTube does not publish the number. Phone verification does not by itself lift it. After the cap, wait 24 hours. Instagram schedules Reels in the app, and the computer posting steps end at Share. TikTok Studio can schedule. X API writes have published rate limits. Reddit communities set their own karma and age bars, and Reddit does not publish those numbers.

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

Make the picture in the shape each place wants first. `mktg media encode` keeps the shape it is given. To write every place from one film, use `mktg media repurpose`.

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

Then run `mktg media check <file> --platform x`, `linkedin`, `vertical`, `ig`, `tiktok` or `shorts` on each video.

## LinkedIn

People read it at work, between two other things. They like to see how somebody decided something, with the price of it. PDF slides suit steps: one thought on each, large enough for a phone. A link may stand in the post. When you want them to stay, say it all in the post and put the link in the first answer.

A LinkedIn video is best as MP4 or MOV, 75 KB to 5 GB. It lasts 3 seconds (2 from the mobile app) to 15 minutes, from 256x144 to 4096x2304, with an aspect ratio between 1:2.4 and 2.4:1, 10 to 60 frames a second and 192 Kbps to 30 Mbps. Keep key elements, text and logos away from the top, bottom and sides ([LinkedIn video requirements](https://www.linkedin.com/help/linkedin/answer/a548372)).

## X, Threads, Bluesky

Short, and like talking. X is fastest and forgives an unfinished thought. Threads is more of a conversation. On Bluesky people open links and dislike anything that smells of advertising. A picture of the real thing beats a card with a quote on it.

A video on an X post lasts 0.5 seconds to 20 minutes and at most 512 MB for a default account; X Premium and verified accounts can post up to 6 hours and 16 GB ([X media upload docs](https://docs.x.com/x-api/media/introduction)). X recommends H.264 High Profile at 30 or 60 frames a second with AAC LC audio, at 1280x720, 720x1280 or 720x720 ([X media best practices](https://docs.x.com/x-api/media/quickstart/best-practices)).

## Instagram

The first slide or the first second decides. Write the text of each slide and say what is in the picture: `1: the two jars. "Same beans. One is undrinkable."` Six to ten slides are enough. The caption adds what the pictures cannot show. Two or three tags that name the topic, or none.

An Instagram caption can have 2,200 letters. Instagram lets you use up to 5 hashtags on a post ([Instagram Help](https://help.instagram.com/351460621611097)), although the [publishing API docs](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media#reels-specs) still list 30.

A reel sent through the API ([Meta's Reel specifications](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media#reels-specs)):

- MP4 or MOV, with the moov atom at the front and no edit lists. H.264 or HEVC video, AAC audio at up to 48 kHz, mono or stereo.
- 23 to 60 frames a second, at most 1920 pixels wide. 9:16 is recommended to avoid cropping.
- 3 seconds to 15 minutes, at most 300 MB, variable bitrate up to 25 Mbps.
- Cover: a JPEG in sRGB, at most 8 MB, 9:16 recommended. Any other shape is cropped to its middle 9:16, and a reel shared to the feed shows its middle square. Check the profile grid preview too, and keep the cover's text in the middle.

For ads in [Reels](https://www.facebook.com/business/ads-guide/update/video/instagram-reels) and [Stories](https://www.facebook.com/business/ads-guide/update/video/instagram-story), Meta says to keep the top 14%, the bottom 35% and 6% on each side free of key elements, text and logos (read on 1 January 2027). On 1080x1920 the bottom is 672 pixels.

## TikTok, reels and Shorts

TikTok, through the [Content Posting API](https://developers.tiktok.com/docs/en/content-posting-api-media-requirements): MP4 with H.264 is recommended (WebM and MOV also work), 23 to 60 frames a second, each side 360 to 4096 pixels, at most 4 GB. Every creator can post 3 minutes, some 5 or 10; ask Query Creator Info for the creator's maximum. The [posting request](https://developers.tiktok.com/doc/content-posting-api-reference-direct-post) takes a caption of up to 2,200 UTF-16 units, with hashtags separated by spaces or line breaks. Its cover is a frame chosen with `video_cover_timestamp_ms`, in milliseconds; without it TikTok uses the first frame. For ads, TikTok's [in-feed ad specs](https://ads.tiktok.com/help/article/tiktok-auction-in-feed-ads?lang=en) have safe-zone templates that depend on the video's shape and the caption length, so check the preview for the caption and the buttons on the right.

Write a script: what is seen, what is said, what stands on the screen. The result first, how it was made after that. Speak as you would to one person. Many watch without sound, so the words stand on the screen too. 15 to 45 seconds for one thought. The rights to the music must cover a business account.

Show the hook at once: in the first 1 to 2 seconds on TikTok, Instagram Reels and YouTube Shorts, within 3 seconds on LinkedIn, and in the first 5 to 10 seconds of a long YouTube video. Make the first seconds understandable with the sound off. These are writing guidelines, not limits of the platforms.

> **0 to 2 s** Two glasses side by side, one clear, one cloudy. *Says:* "Same beans, same water. This one went down the sink."
> **2 to 20 s** Weighs the coffee, pours. *On screen:* 80 g for 1 litre. *Says why.*
> **20 to 28 s** Drinks, nods. Ends there.

### YouTube Shorts

YouTube counts a square or vertical video of up to three minutes as a Short. A Short longer than one minute with an active copyright claim is blocked everywhere, so check the rights to its sound ([YouTube Help](https://support.google.com/youtube/answer/15424877?hl=en)). A verified account can upload a custom Short thumbnail: 9:16, recommended 2160x3840 and at least 640 pixels high, up to 50 MB from a desktop. Don't use a 16:9 thumbnail for a vertical video; YouTube replaces it with an automatic 4:5 one on the home, explore and subscription pages ([YouTube thumbnails](https://support.google.com/youtube/answer/72431?hl=en)).

## Reddit

Read the rules of the community and its ten best posts first. Say in the second sentence that it is your company. The title says what is in the post. Give the whole answer, also what did not work, and stay for the questions. When you have never written there, answer other people for a few weeks before your first post. That is the owner's to do, from their own account.

## When to post

Start with the insights of the account itself: when its own followers are there. Without that, these times from Buffer's studies are a first guess, in the audience's local time. They are not rules of the platforms. Try two times for a few weeks and keep the one that does better.

| Place | Local time | Source |
|---|---|---|
| X | Tuesday 9 AM, then Wednesday 9 to 10 AM; weekdays 9 to 11 AM most reliable | [Buffer](https://buffer.com/resources/best-time-to-post-on-twitter-x/) |
| LinkedIn | 3 to 8 PM; best Wednesday 4 PM | [Buffer](https://buffer.com/resources/best-time-to-post-on-linkedin/) |
| Instagram | Evenings 6 to 11 PM on most weekdays; Reels may differ | [Buffer](https://buffer.com/resources/when-is-the-best-time-to-post-on-instagram/) |
| TikTok | Evenings 6 to 11 PM; best Sunday 9 AM | [Buffer](https://buffer.com/resources/best-time-to-post-on-tiktok/) |
| YouTube | Shorts: evenings, top slots Friday 4, 6 and 7 PM. Long-form: Sunday 10 AM, mornings 8 to 11 AM | [Buffer](https://buffer.com/resources/best-time-to-post-on-youtube/) |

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

## YouTube long-form

Use 16:9, for example 1920x1080 or 3840x2160. Don't add padding or black bars to the video itself: YouTube's player adapts to the shape of each video ([YouTube resolution and aspect ratios](https://support.google.com/youtube/answer/6375112?hl=en)). YouTube recommends an MP4 with H.264 video and AAC-LC audio, at the frame rate it was recorded ([recommended upload encoding](https://support.google.com/youtube/answer/1722171?hl=en)). The custom thumbnail is 16:9, recommended 3840x2160 and at least 640 pixels wide ([YouTube thumbnails](https://support.google.com/youtube/answer/72431?hl=en)).
