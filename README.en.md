<img src="docs/cabecera.png" alt="Strava Wrapped: a year in sport, as an animated wrapped">

[Español](README.md) | **English**

Turns a Strava data export into an animated wrapped, with music, a quiz and a trading card based on training style. It is created with an AI agent or a chatbot that supports skills, and opens on a phone or a computer. This project is not affiliated with any of the brands that may be mentioned.

The wrapped itself is in Spanish only. Working on the english version...

<p align="center">
  <img src="docs/anim-1.webp" width="32%" alt="Cover and receipt with the year's totals">
  <img src="docs/anim-2.webp" width="32%" alt="Pool lengths and elevation gain in Everests">
  <img src="docs/anim-3.webp" width="32%" alt="Strava top % and personality card">
</p>

<details>
<summary><b>See all 18 screens</b></summary>
<br>
<img src="assets/referencia/pantallas.jpg" alt="The 18 screens of the wrapped">
</details>

<sub>The images show a made-up athlete.</sub>

## Usage

**1. Request the archive from Strava.** On the website: Settings > My Account > "Download or Delete Your Account" > request the archive. A `.zip` arrives by email.

**2. Install the skill:**

- **In a chatbot** (Claude, ChatGPT, Gemini, others...): download [strava-wrapped.zip](https://github.com/fuenteess/strava-wrapped/releases/latest/download/strava-wrapped.zip) and upload it without unzipping.
  - Claude: Plugins > Add > Upload plugin. Code execution must be enabled in the settings.
  - ChatGPT: Plugins > Skills > Add > Upload from your computer. Not available on every plan.
- **In an agent** (Claude Code or others): clone the repository into its skills folder. Requires [Node](https://nodejs.org) 22 or later.

  ```bash
  git clone https://github.com/fuenteess/strava-wrapped ~/.claude/skills/strava-wrapped
  ```

  **NO PAID AI AGENT?** It also works in free agents such as [Opencode](https://opencode.ai/). The steps to use the skill are the same.

**3. Ask for it**, attaching the Strava archive to the chat or giving the agent its path:

> Make a Strava wrapped with this file. The username is _your username_.

The result is an HTML file that opens in the browser.

### Controls

| | Computer | Phone |
|---|---|---|
| Change screen | `←` `→` | Tap the sides |
| Pause | `Space` | Press and hold |
| Mute | `M` | Sound button |
| Save the screen as an image | `S` | Share button |

## Privacy

The wrapped contains no coordinates, but it does include the name, the photo, activity titles and the outline of the routes.

When using a chatbot, the Strava archive is uploaded to its servers. It contains more data than the wrapped uses, such as the email address or messages.

## Made with AI

The code, drawings, music and texts were created with an AI agent, with the relevant design decisions and coordination.

## License

[MIT](LICENSE), except for third-party materials: place names from [GeoNames](https://www.geonames.org) (CC BY 4.0) and the Big Shoulders Display, Inter and DM Mono typefaces (SIL OFL 1.1).

INDEPENDENT PROJECT. Not made, sponsored or endorsed by Strava. As mentioned above, Strava and the other brands mentioned belong to their respective owners.
