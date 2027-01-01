# TRPG Canvas Android

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

Japanese-speaking scenario authors who read and edit desktop-compatible TRPG scenario files on Android phones and tablets.

## Product Purpose

Write on the phone with the same material as the desktop: manuscript, TODO pins, NPC and information library, notes and the relationship map, saved locally and to Android document providers.

## Capabilities and Constraints

Capacitor wraps a React WebView. Keep automatic draft saving, external-file synchronization and conflicts, keyboard viewport handling, and manuscript geometry while the top bar hides on scroll. Nine built-in themes, custom themes and author-selected text size remain available.

- TODO pins and references are edited through bottom sheets; the saved file keeps them as plain text so older releases can open it.
- Android keyboards are almost always composing: suggestions follow the composed text and apply only on tap, after the composition has been committed as typed.
- The relationship map is editable by touch. プロット is read only.
- 書き心地 offers only paragraph focus and block entrance. The drawn caret, key sound and typewriter scrolling belong to the OS keyboard.
- The writing record (calendar and today's count) is per device.
- Android Back and Esc close the topmost sheet first, then return to 本文, then home.

## Brand Commitments

Adapt the desktop's structural index direction and semantic palettes to Android: native-sized touch controls, tonal surfaces, obvious navigation, searchable headings, no desktop rail copied onto the phone.

## Current User Request

2027-01-01: bring the new desktop features to Android, touch first, and redesign the whole Android UI so it reads as the same product as the redesigned desktop: simple, calm, icon-led, with a small bottom navigation. Deleting a device draft never deletes the original file.

## Development Constraints

Do not merge or release without a subsequent user request. Native verification needs an Android emulator or device; screenshots from Electron identify simulator evidence.

## Shared Theme Extension

The user requested black and gold plus other themes on both desktop and Android. Shared `src/themes.mjs` adds 黒金, 桜 and 深海; each platform inherits their semantic colors.
