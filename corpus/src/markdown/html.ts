/**
 * Raw HTML: everything the engine's sanitize schema decides about.
 *
 * The schema is an allowlist, so it has a denominator: the tags it admits,
 * the attributes each may carry, the protocols each URL may use, and the
 * elements it strips with their content. The gate reads all four from the
 * engine and requires each to be written somewhere in the documents, where
 * GFM, math and the diagrams also produce HTML but none of it is authored.
 *
 * Half of an allowlist is what it refuses, so refused tags, attributes and
 * protocols stand beside the admitted ones.
 */
import type { MarkdownCase } from './constructs.ts';

const IMAGE = 'https://loremflickr.com/400/300';

export const MARKDOWN_HTML: readonly MarkdownCase[] = [
  {
    id: 'html-inline',
    probes: 'inline HTML mixed into prose — the rehype-raw path',
    src: `Text with <strong>bold</strong>, <em>italic</em>, <code>code</code>,
<kbd>Ctrl</kbd>+<kbd>C</kbd>, <sub>sub</sub> and <sup>sup</sup>, plus a
<span style="color: rebeccapurple">styled span</span> and an
<abbr title="Total Blocking Time">TBT</abbr>.`,
  },
  {
    id: 'html-inline-text',
    probes: 'the rest of the text-level tags, including the obsolete ones models still write',
    src: `<b>Bold</b>, <i>italic</i>, <s>wrong</s>, <strike>struck</strike>, <tt>teletype</tt>,
<del cite="https://example.test/why">removed</del><ins cite="https://example.test/why">added</ins>,
<mark>marked</mark>, <q cite="https://example.test/quote">quoted</q>, <samp>output</samp>,
<var>n</var> and <ruby>漢<rp>(</rp><rt>kan</rt><rp>)</rp>字<rp>(</rp><rt>ji</rt><rp>)</rp></ruby>.`,
  },
  {
    id: 'html-block',
    probes: 'block-level HTML containing markdown, which rehype-raw has to reconcile',
    src: `<details>
<summary>What the gate checks</summary>

Every claim the corpus makes, against the tool that would render it:

- mermaid parses
- math renders
- documents do not swallow their tails

</details>

<figure>
  <img src="${IMAGE}" alt="A photograph">
  <figcaption>An image inside a figure element.</figcaption>
</figure>`,
  },
  {
    id: 'html-block-tags',
    probes: 'headings, lists, quotes and rules written as tags instead of Markdown',
    src: `<section>
<h1>One</h1><h2>Two</h2><h3>Three</h3><h4>Four</h4><h5>Five</h5><h6>Six</h6>
<p>A paragraph<br>on two lines.</p>
<blockquote cite="https://example.test/source">A quote.</blockquote>
<hr>
<ul><li>bullet</li></ul>
<ol start="3" reversed><li value="5">numbered</li></ol>
<dl><dt>Term</dt><dd>Its definition.</dd></dl>
<pre>kept   as
  typed</pre>
</section>

<div align="center">

**Markdown** inside a centred block.

</div>`,
  },
  {
    id: 'html-table',
    probes: 'an HTML table, which takes a different path from a GFM one',
    src: `<table>
  <thead>
    <tr><th>Family</th><th>Updates</th><th align="right">1.15 MB</th></tr>
  </thead>
  <tbody>
    <tr><td>cold</td><td>1</td><td align="right">5009 ms</td></tr>
    <tr><td>steps</td><td>100</td><td align="right">2285 ms</td></tr>
    <tr><td>scale</td><td>50283</td><td align="right">did not finish</td></tr>
  </tbody>
</table>`,
  },
  {
    id: 'html-table-spans',
    probes: 'merged cells and presentational attributes, which GFM tables cannot express',
    src: `<table border="1" cellpadding="4" cellspacing="0" frame="box" rules="all" summary="Quarterly totals" width="100%">
  <thead>
    <tr valign="top"><th id="q" scope="col" abbr="Qtr" axis="time">Quarter</th><th id="t" colspan="2" scope="colgroup">Total</th></tr>
  </thead>
  <tbody>
    <tr><td headers="q" rowspan="2" char="." charoff="2" nowrap>Q1</td><td headers="t">10</td><td>12</td></tr>
    <tr><td>14</td><td>16</td></tr>
  </tbody>
  <tfoot>
    <tr><td>Sum</td><td colspan="2">52</td></tr>
  </tfoot>
</table>`,
  },
  {
    id: 'html-media',
    probes: 'images with their sizing attributes, and a picture whose sources the browser chooses between',
    src: `<img src="${IMAGE}" alt="A photograph" title="Hover text" width="400" height="300" border="0" hspace="4" longdesc="https://example.test/description">

<picture>
  <source srcset="${IMAGE}?wide" media="(min-width: 60rem)">
  <img src="${IMAGE}" alt="Falls back to this">
</picture>`,
  },
  {
    id: 'html-links',
    probes: 'every URL protocol the schema admits, relative URLs, and the ones it refuses',
    src: `<a href="https://example.test">https</a>, <a href="http://example.test">http</a>,
<a href="mailto:corpus@example.test">mailto</a>, <a href="irc://irc.example.test/corpus">irc</a>,
<a href="ircs://irc.example.test/corpus">ircs</a>, <a href="xmpp:corpus@example.test">xmpp</a>,
<a href="/docs" hreflang="en" rev="help">relative</a> and <a href="#html-links">a fragment</a>.

<blockquote cite="http://example.test/a">Cited over http.</blockquote>
<img src="http://example.test/a.png" alt="over http" longdesc="http://example.test/a.txt">

Refused: <a href="tel:+100">tel</a>, <a href="ftp://example.test">ftp</a>,
<a href="data:text/html,hi">data</a> and <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="a data image">.`,
  },
  {
    id: 'html-task-input',
    probes: 'the one form control the schema admits, forced into an inert checkbox',
    src: `<ul class="contains-task-list">
  <li class="task-list-item"><input type="checkbox" checked disabled> done</li>
  <li class="task-list-item"><input type="text" value="becomes a checkbox"> not a text field</li>
</ul>

<ol class="contains-task-list other-class"><li>an ordered one</li></ol>`,
  },
  {
    id: 'html-accessibility',
    probes: 'ARIA references, whose ids are rewritten together with the ids they point to',
    src: `<h2 id="results" class="sr-only">Results</h2>
<p id="note">Measured on one machine.</p>

<table aria-labelledby="results" aria-describedby="note" aria-label="Results"><tr><td>1</td></tr></table>
<ul aria-labelledby="results" aria-describedby="note" aria-label="List"><li>1</li></ul>
<ol aria-labelledby="results" aria-describedby="note" aria-label="Steps"><li>1</li></ol>
<dl aria-labelledby="results" aria-describedby="note" aria-label="Terms"><dt>1</dt><dd>one</dd></dl>
<a href="#note" aria-labelledby="results" aria-describedby="note" aria-label="To the note">note</a>
<img src="${IMAGE}" alt="" aria-labelledby="results" aria-describedby="note" aria-label="Chart">
<details open><summary aria-labelledby="results" aria-describedby="note" aria-label="More">More</summary>Shown.</details>`,
  },
  {
    id: 'html-renderer-attributes',
    probes: 'attributes the renderer writes itself, copied from its own output into a document',
    src: `<sup><a href="#fn-9" id="fnref-9" data-footnote-ref aria-describedby="footnote-label">9</a></sup>

<section data-footnotes class="footnotes"><ol><li id="fn-9">
<a href="#fnref-9" data-footnote-backref class="data-footnote-backref">back</a></li></ol></section>

<code class="language-ts">const x = 1;</code>, <code class="math-inline">x^2</code>,
<code class="math-display">y^2</code> and <img src="${IMAGE}" alt="pending" data-status="generating">.`,
  },
  {
    id: 'html-global-attributes',
    probes: 'every attribute the schema admits on any tag, most of them inert outside the element they belong to',
    src: `<div id="g1" title="t" lang="en" dir="ltr" accesskey="k" tabindex="0" itemprop="name" itemscope itemtype="https://schema.example/Thing">text</div>
<div accept="image/*" accept-charset="utf-8" action="/a" enctype="text/plain" method="get" for="g1" label="l" maxlength="9">form attributes</div>
<div checked multiple readonly selected name="g2" prompt="p" value="v" size="3" rows="2" cols="4" datetime="2026-01-01">field attributes</div>
<div charset="utf-8" clear="both" color="red" compact noshade span="2" height="10" vspace="2">presentation attributes</div>
<div coords="0,0,1,1" shape="rect" usemap="#m" ismap nohref>image-map attributes</div>`,
  },
  {
    id: 'html-comments',
    probes: 'HTML comments, which remark-remove-comments strips',
    src: `<!-- a leading comment -->
Visible text.
<!-- a comment
     spanning
     several lines -->
More visible text. <!-- a trailing inline comment -->`,
  },
  {
    id: 'html-declarations',
    probes: 'the HTML blocks that are not tags: a processing instruction, a declaration and CDATA',
    src: `<?php echo 'not run'; ?>

<!DOCTYPE html>

<![CDATA[ x < y ]]>

Text after them.`,
  },
  {
    id: 'html-sanitize-hazards',
    probes:
      'what rehype-sanitize must strip — present so the corpus states the expected outcome rather than avoiding the subject',
    src: `<script>window.__corpus = 'must not run';</script>

<img src="x" onerror="window.__corpus = 'must not run'">

<a href="javascript:void(0)">a javascript: href</a>

<iframe src="https://example.test"></iframe>

<style>body { display: none; }</style>`,
  },
  {
    id: 'html-raw-text',
    probes: 'elements whose content is not markup, stripped with that content',
    src: `<title>must not become the page title</title>

<textarea><b>not bold</b></textarea>

<xmp><b>not bold</b></xmp>

<noembed>hidden</noembed>

<noframes>hidden</noframes>

Text after them.`,
  },
  {
    id: 'html-engine-tags',
    probes: 'the placeholder elements the engine uses internally, forged in a document — only their text may survive',
    src: `A forged <footnote-sup label="a">note</footnote-sup>, <cross-chunk-link label="b">link</cross-chunk-link>
and <cross-chunk-image label="c" alt="d"></cross-chunk-image>.

With every attribute: <footnote-sup label="a" localoccurrence="2" localnumber="7" documentid="other">note</footnote-sup>,
<cross-chunk-link identifier="b" label="b" referencetype="full" documentid="other" localurl="javascript:void(0)" localtitle="forged">link</cross-chunk-link>
and <cross-chunk-image identifier="c" label="c" alt="d" referencetype="full" documentid="other" localurl="javascript:void(0)" localtitle="forged"></cross-chunk-image>.`,
  },
  {
    id: 'html-unknown-tags',
    probes: 'custom elements and tags outside the allowlist: unwrapped, with their text kept',
    src: `<my-widget size="3">Text in a custom element</my-widget>, a <button>button</button>,
<font color="red">a font tag</font>, <center>centred</center> and <u>underlined</u>.`,
  },
  {
    id: 'html-plaintext',
    terminal: true,
    probes:
      'the one tag HTML gives no way to close: the browser reads everything after it as its text, and it is stripped',
    src: '<plaintext>',
  },
];
