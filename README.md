# Artful Explorer

I need to user test one of my ideas for a startup. We want to make an audio guide that can personalize the experience of museum visitors. this should be done by asking the user for his preferences and adapting descriptions of art works automatically. the audio guide should also be interactive, so the user can interrupt etc.
can you make a simple mock up page, i will later provide you with the artwork and generic descriptions. I can give you a chatGPT token that you can use for personalizing the descriptions

This project was built with [Lovable](https://lovable.dev).

The `usability-demo` branch includes Realtime Mini voice, visit memory, and
background museum research delivered as quiet cue cards. See
[Realtime setup and cue-card flow](docs/realtime-cue-cards.md). Configure the
server key in ignored `.env.local`, using `.env.example` as a reference.

Team handoff, outstanding behavior changes, and acceptance test scenarios:
[Handoff and testing](docs/handoff-and-testing.md).

**Live app**: https://muse-me-audio.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/1242d917-d602-4c63-be51-933386df15e5).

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
