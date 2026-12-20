---
title: Images and privacy
description: Why your images stay in a private bucket, which files of published notes become readable to whom, and what that means for your website.
draft: false
order: 4
---
SupaBase Jump uploads every attachment in your vault, not only the ones on your website: holiday photos, scanned letters, the PDF of a draft. This page explains how SupaBase CMS lets your website show the images of your public notes while everything else stays private.

## The files stay where SupaBase Jump puts them

SupaBase Jump stores attachments in a private storage bucket called `vault-attachments`. SupaBase CMS doesn't copy them anywhere. Its setup SQL adds one read rule to the bucket, the storage policy `"CMS: media of published content"`: a reader may download a file while a note that reader may read uses it. With the project's public key, that means public notes. "Uses" means that the note names the file in `cover`, `banner`, `ogImage` or `icon`, or embeds or links it in its text. Notes here are pages, content notes and live collection entries. The settings count too: the files they name as the site's **Favicon**, **Logo** and **Cover** are always readable. They belong to the whole site: a browser shows the favicon in its tab, a website usually shows the logo in its header, and a shared link shows the cover. No other file in the bucket can be read, except by you, signed in as the owner of the vault.

There are two other ways to do it, and both cost more. A public bucket would expose every file in your vault, and the images of your drafts with them. Uploading the website's images a second time, to a separate public place, would need network code and a key in the plugin, plus a second copy that can fall out of step with the first. With the policy, the file you dropped into Obsidian is the file your website shows.

The policy belongs to SupaBase CMS. The removal SQL drops it again, and SupaBase Jump's own rules for the bucket stay as they are.

## Checked at download time

The storage policy asks the same question as the views: is a note this reader may read using this file right now? It asks when the file is requested, so images follow the rules on [[What is public and when]] without any extra step. The cover of "Bake the loaf", scheduled for January, can't be downloaded in December, even by someone who guesses its name. On the morning the post goes live, the cover can be downloaded too. When you set a post back to draft, its images become private again, unless another public note still uses them.

A file is public as soon as one public note uses it. If a draft and a published post share a photo, the photo is readable because of the post. Collection entries count like any other public note. Since entries are live unless they say `draft: true`, the photo embedded in Mia's author note is readable as soon as that note is synced, whether or not authors get pages of their own. A media note never makes a file readable on its own. It only describes the file, and becomes readable together with it.

This has two consequences for your website. Once a visitor's browser or your build has downloaded an image, the policy can't take it back, and a cached copy outlives the note. And the file name of every public image is visible to anyone who reads `cms_media`, so name files as you would name them on any website.

A cached copy can also outlive a change. If Mia replaces `loaf.jpg` with a better photo under the same name, the key stays the same. The `version` column of `cms_media` changes with the file, so a website that puts it into its image addresses or cache keys shows the new photo at once.

## Images of members-only notes

The images of a note with `access: members` are for members. When Mia's class recipe embeds a photo of the shaped dough, her signed-in students can download it, and a request with only the public key gets nothing. If a public post uses the same photo, the photo is public because of that post, as above. You, signed in as the owner of the vault, can read every file of the site, which a draft preview needs.

A website has to send the reader's own access token when it downloads these images, and must not put them in a cache that every visitor shares. [[Read your content from a website]] covers the website's side, in its section on signed-in readers.

## Where attachments live in the vault

Each area keeps its attachments in its own folder. The pages have `pages/_attachments`, and each content base and each collection has its own **Attachments folder** setting, by default `_attachments` inside its folder: `content/posts/_attachments`, `collections/authors/_attachments`. With Multipage content on and **Store attachments in folder** turned on, each multipage post gets its own folder too, such as `content/posts/Bread handbook/_attachments`. When you paste or drop an image into a CMS note, the plugin saves it in the attachments folder that belongs to the note, and creates the folder when it is missing. Other notes in your vault keep Obsidian's own attachment setting.

So the images sit next to the notes that use them, and moving a base's folder or a multipage post's folder takes its images along. The CMS treats nothing in these folders as a note, so a stray markdown file next to your images never turns into a page, and **Check all content** skips them.

The folder doesn't decide whether a file is public. The database finds a linked file wherever it is in the vault, apart from hidden folders such as `.obsidian`, and makes it readable only because a public note uses it. The attachments folders only keep your images tidy and separate from your notes.

Links to images resolve by name like links to notes ([[Addresses, links and redirects]]). Two files called `cover.jpg` in different folders make every `![[cover.jpg]]` ambiguous, so give attachments unique names too.

## Why downloads say text/plain

SupaBase Jump uploads every file with the content type `text/plain`, whatever it contains. SupaBase CMS can't change that without touching SupaBase Jump's files, which it never does. Instead it works out the real type from the file extension and puts it in the `mime` column of `cms_media`: `image/webp` for a `.webp`, `application/pdf` for a `.pdf`. A website that serves the files itself has to set the content type from that column, not from the download.

## Resizing

If your project has Supabase's image transformations, `cms_media` gives every image except SVG and ICO a `render` path that resizes it on request, next to its `download` path. Without them, resize the originals while your website builds; [[Read your content from a website]] shows both.

## Alternative text

An image on a website needs a short description for people who can't see it. SupaBase CMS takes it from the note first: `coverAlt`, `bannerAlt`, or the text after the `|` in an embed such as `![[crumb.webp|A sourdough loaf on a board]]`. If the note gives none, it uses the `alt` of the file's media note. That is why media notes exist: when Mia uses the same photo of her oven in a dozen posts, one note in `collections/media` describes it once, together with its caption, credit and size. An image without either gets a `missing-alt` problem. [[Describe images with media notes]] shows how to write one.
