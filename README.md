# Smart Detour Demo

I am doing a Computer Networks project based on the research paper:

“A Congestion Control Framework Based on In-Network Resource Pooling”

I have uploaded the research paper.

READ THE PAPER CAREFULLY FIRST and use the paper as the primary source.

IMPORTANT:

For the current stage, I DO NOT want to use ns-3, Mininet, OMNeT++, Python network simulators, or any other network simulator.

I need a simple WEB-BASED PRELIMINARY DEMONSTRATION that I can show my professor before requesting an extension for the full ns-3 implementation.

This is NOT supposed to be presented as an actual packet-level network simulation.

It should be a conceptual/computational model that demonstrates the difference between:

1. EXISTING/TRADITIONAL CONGESTION CONTROL

2. OUR PROPOSED INRPP-BASED APPROACH

The purpose is to show:

- the problem with the existing approach

- the core idea of INRPP

- how in-network storage can help

- how a detour can utilize otherwise-unused capacity

- how backpressure prevents cache overflow

- comparative performance metrics

Later, I will implement the complete protocol properly in ns-3.

==================================================

TECHNOLOGY

==================================================

Use ONLY:

- HTML

- CSS

- Vanilla JavaScript

NO:

- React

- TypeScript

- Tailwind

- Bootstrap

- Node.js

- npm

- external libraries

- backend

- database

Keep the project extremely simple and easy to understand.

Structure:

project/

├── index.html

├── style.css

└── script.js

==================================================

WEBSITE

==================================================

Create a clean academic-looking website with TWO MAIN SECTIONS/PAGES.

PAGE 1:

"Existing vs Proposed Approach"

PAGE 2:

"INRPP Conceptual Model"

Provide navigation between the two.

==================================================

PAGE 1 — COMPARATIVE STUDY

==================================================

Create an interactive comparison between:

A. Traditional congestion control

B. INRPP-inspired approach

Use a simple common network scenario based on the paper's dumbbell topology.

Scenario:

- 3 flows

- shared bottleneck

- bottleneck capacity = 10 Mbps

- alternative one-hop detour = 10 Mbps

- packet size = 1500 bytes

- flows start at different times

- traffic demand is higher than the bottleneck capacity

These values are based on the paper where appropriate.

The user should be able to click:

"Run Comparison"

Then perform a simple discrete-time computational model in JavaScript.

DO NOT pretend this is packet-level network simulation.

Instead, model traffic over time using variables such as:

- offered traffic

- bottleneck capacity

- detour capacity

- transmitted traffic

- queued traffic

- dropped traffic

- cache occupancy

- flow completion time

==================================================

TRADITIONAL MODEL

==================================================

Represent the conventional approach conceptually.

When offered traffic exceeds bottleneck capacity:

- traffic accumulates at the bottleneck queue

- once the queue is full, packets are dropped

- congestion causes the sending rate to decrease

- unused detour capacity remains unused

Calculate:

- total throughput

- packet loss

- average queue size

- flow completion time

- link utilization

==================================================

INRPP-INSPIRED MODEL

==================================================

Implement a simplified model based directly on the central ideas in the paper.

Use:

1. PUSH

2. STORE_AND_DETOUR

3. BACKPRESSURE

PUSH:

If the primary interface has sufficient capacity:

- forward traffic normally

- don't use the cache

STORE_AND_DETOUR:

When the primary path becomes congested:

- store excess traffic in an in-network cache

- use available detour capacity

- reduce pressure on the bottleneck

- drain the cache using available network resources

BACKPRESSURE:

If the cache approaches its high threshold:

- reduce incoming traffic

- prevent cache overflow

- conceptually propagate congestion information upstream

The model should clearly show the state changing over time.

==================================================

IMPORTANT INRPP CONCEPTS

==================================================

Use the terminology from the paper:

- Push

- Store & Detour

- Backpressure

- Disable Backpressure

- Cache

- High threshold

- Low threshold

- Detour

- Probe

- Spare capacity

- Slow-down notification

- Cancel notification

- Nonce

However, DO NOT implement every protocol detail in this preliminary version.

Only implement the mechanisms necessary to demonstrate the central idea.

Clearly label anything that is simplified.

For example:

"Preliminary conceptual model — simplified representation of INRPP.

Full protocol implementation and packet-level validation will be performed in ns-3."

==================================================

VISUALIZATION

==================================================

Make the comparison visually obvious.

Show a network diagram:

Sender 1 ────────\

Sender 2 ───────── Router ─── Bottleneck ─── Receiver

Sender 3 ────────/       \

                         Detour

                           \

                            Receiver

For the INRPP page, show:

Primary Path

Cache

Detour Path

Animate traffic using simple circles/packets moving across the diagram.

When congestion occurs:

Traditional:

- packets accumulate at bottleneck

- queue fills

- packets are dropped

INRPP:

- packets enter cache

- some traffic uses detour

- cache drains

- backpressure appears if cache gets too full

Keep the animation simple.

==================================================

COMPARATIVE RESULTS

==================================================

After running the model, display a table:

Metric | Traditional | INRPP-inspired

Include:

- Total Throughput

- Packet Loss

- Average Queue Size

- Maximum Queue Size

- Flow Completion Time

- Bottleneck Utilization

- Detour Utilization

- Cache Usage

Also generate simple charts using native HTML/CSS/Canvas or SVG.

Charts:

1. Throughput vs Time

2. Queue/Cache Occupancy vs Time

3. Link Utilization

4. Flow Completion Time

Do not use external chart libraries.

==================================================

IMPORTANT — DO NOT FABRICATE RESULTS

==================================================

The results should be generated by the JavaScript model itself.

Do NOT hard-code impressive numbers.

The purpose is to demonstrate the mechanism, not to reproduce the paper's exact experimental results.

Do NOT claim:

"INRPP is X% better"

unless that number is actually calculated by the implemented model.

Clearly state:

"These are preliminary conceptual-model results and are not the results reported by the research paper."

==================================================

PAPER COMPARISON

==================================================

Include a small section:

"What the paper proposes"

Explain:

Traditional:

End-to-end congestion control primarily responds by adjusting the sender's transmission behavior.

INRPP:

Uses intermediate network resources, including router-side storage and detour paths, to better utilize available resources while using backpressure when storage becomes congested.

Also mention that the paper evaluates INRPP using ns-3 and compares it with existing approaches.

Do not invent claims that aren't supported by the paper.

==================================================

SECOND PAGE — INRPP CONCEPTUAL MODEL

==================================================

Create a more detailed interactive visualization of INRPP.

Show a router/interface with:

PRIMARY INTERFACE

CACHE

DETOUR INTERFACE

Show the state machine:

PUSH

  ↓

STORE & DETOUR

  ↓

BACKPRESSURE

  ↓

DISABLE BACKPRESSURE

  ↓

PUSH / STORE & DETOUR

Allow the user to start/stop/reset the model.

Display in real time:

State:

PUSH / STORE & DETOUR / BACKPRESSURE

Cache:

XXX KB / 1.25 MB

Primary utilization:

XX%

Detour utilization:

XX%

Queue:

XX KB

Backpressure:

ON/OFF

Also show a simple event log:

10.0s — Bottleneck congestion detected

10.1s — Entered STORE & DETOUR

10.2s — Detour traffic increased

...

etc.

These events should actually be generated by the model.

==================================================

SIMPLIFICATIONS

==================================================

At the bottom of the website, include:

"Scope of this preliminary model"

- Conceptual computational model

- Not a packet-level network simulator

- Simplified INRPP state machine

- Simplified traffic generation

- Simplified detour behavior

- Simplified backpressure

- No real packet transmission

- No real network sockets

- No ns-3

Then:

"Next Phase"

"Full INRPP protocol implementation and validation will be performed using ns-3."

==================================================

CODE STYLE

==================================================

Keep the code student-friendly.

VERY IMPORTANT:

- Do not over-engineer.

- Do not create unnecessary classes.

- Do not create unnecessary files.

- Use simple functions.

- Use simple variable names.

- DO NOT use camelCase.

- Prefer snake_case or lowercase names.

- Minimal comments.

- Code should look like something a university student could realistically write and explain in a viva.

- Avoid AI-looking abstractions.

- Avoid unnecessary design patterns.

- Avoid unnecessary libraries.

==================================================

FINAL REQUIREMENT

==================================================

Before giving me the code:

1. Read the paper carefully.

2. Identify exactly which INRPP concepts are being represented.

3. Explain which parts are simplified.

4. Make sure the website does NOT falsely claim to be a full INRPP implementation.

5. Make sure the comparative results are calculated by the model.

6. Make the demonstration visually clear enough that I can show it to my professor.

The main goal is:

"Show a preliminary comparative study demonstrating why the INRPP idea could improve utilization of available network resources compared with a conventional congestion-control approach, and use this as the basis for requesting time to implement and validate the complete INRPP protocol in ns-3."

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://inrp-demo-space.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/bccedffa-1755-4916-9a73-82b2f5e63be1).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
