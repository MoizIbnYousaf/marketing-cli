# What the For You feed on X rewards

Read this when posts for X are the point of the campaign, or when somebody asks why a post on X was hardly seen. X publishes the code: https://github.com/xai-org/x-algorithm. Checked against it on 23 December 2026. The numbers change often: look them up again in `vm-ranker/params.rs` before you quote one.

## How a post gets into a feed

1. Posts older than 48 hours, posts the reader has seen, and posts with a word the reader muted are out before anything is scored.
2. For each reader a model guesses how likely they are to do each thing below. Each guess is multiplied by a weight, and the sum is the score.
3. The second post by the same author in one feed keeps 63% of its score, the third 44%, and never less than 25%.
4. A post from somebody the reader does not follow keeps 75%. Accounts that few people have seen so far get a lift.

## The weights

| The reader | Weight |
|---|---|
| Copies the link to share it | 20 |
| Quotes it | 7 |
| Replies | 5, and 15 more when the two follow each other |
| Sends it in a message | 5 |
| Follows the author | 4 |
| Shares it another way | 2.1 |
| Reposts | 1 |
| Likes | 0.7 |
| Opens the post / opens its link | 0.27 / 0.2 |
| Opens the profile / opens a video | 0 |
| Says "not interested", mutes, blocks | -62, -59, -31 |
| Reports | -234 |

Time spent reading or watching counts on its own, by the second. **A weight belongs to a guess about one reader, never to a count:** "one report cancels 300 likes" is wrong, and X says so.

## What follows for the writing

- Write the post one reader would send to one other person. Sharing weighs far more than liking.
- Say something a person can answer from their own work. A reply from somebody they follow back is worth most, so answer the ones that come.
- Put the subject and the claim in the first line. People who scroll past cost the reading time.
- Spread the posts over the day. Three in an hour compete with each other in the same feed.
- A link is not punished in these weights. It counts little, so the post must be worth reading without it.
- Bait that makes people mute or tap "not interested" costs more than its likes bring.
- After two days a post is out of this feed. A good one can be told again later, in new words.

This is the feed's side only. What this account's own readers like shows in its own results: compare those first.
