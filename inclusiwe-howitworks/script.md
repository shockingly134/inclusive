# InclusiWE: how it works

> Covers 0:40 to 3:00 of the InclusiWE film. Each scene's `min` matches its slot
> in the master timeline, so the demo clips line up when you edit.

## hybrid {min=24 chapter="Hybrid inference"}
We use [#hybrid] hybrid inference. [#nano] Gemini Nano handles private notes and family summaries, [#device] on device.
[#flash] {Gemini 2.5 Flash|Gemini two point five Flash} researches venue text, photos and video in the cloud, [#strip] using practical requirements stripped of names and notes.
[#server] Our server checks evidence and calculates rankings.
[#fail] Private model calls stop if local inference can't be verified.

## plan {min=14 chapter="Plan an outing"}
[#who] Choose who's joining, [#journey] set the journey, and [#vet] vet one place.
Here, we're checking [#c1] step-free entry, [#c2] quieter surroundings and [#c3] rest stops.
[#diet] Medical diet details still need a direct conversation with the venue.

## evidence {min=21 chapter="Evidence you can open"}
[#places] Google Places supplies venue details; [#routes] Routes supplies the {MRT|M R T} approach.
[#gemini] Gemini extracts observations from reviews, photos and video.
[#gate] Our server checks text quotes against their sources and validates media references.
[#open] Open an observation to see its photo region or video timestamp.
[#unknown] Unknowns stay visible.

## engine {min=18 chapter="The scoring engine"}
[#matrix] Behind each result, our matrix matches evidence to the group's needs.
[#formula] The score combines venue fit, the journey, budget and evidence confidence.
[#tiers] Essential needs carry more weight.
[#barrier] A critical barrier sharply reduces the score; [#age] older evidence carries less weight.

## fixes {min=18 chapter="Fix and re-score"}
[#suggest] The app suggests changes to arrival method or visit time when they improve the calculated score.
[#apply] Apply a change, and it recalculates using the evidence.
[#helped] We can see what helped, [#check] and what still needs checking.

## rank {min=13 chapter="Find and Rank"}
[#alts] If this place still doesn't work, Find and Rank compares alternatives using the same rules.
[#explain] Each result explains its score, so we can choose, keeping everyone's needs in view.

## reviews {min=13 chapter="Learn and share"}
[#after] After a visit, people can share specific checks, [#media] text, voice, photos or video.
[#cache] Their dated observations join the community cache, [#next] so the next family can use what they learned.

## tests {min=10 chapter="Tested where it matters"}
We tested the difficult cases: [#t1] cloud responses to private tasks, [#t2] unsupported quotes, [#t3] and missing evidence.
[#pass] All {67|sixty-seven} tests passed.

## close {min=9 hold=1.5}
[#photo] We want more families in the same photograph.
[#brand] {InclusiWE|Inclusive}. [#tag] Everyone deserves memories.
