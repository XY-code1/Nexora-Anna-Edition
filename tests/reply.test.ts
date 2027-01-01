import {renderToStaticMarkup} from "react-dom/server";
import {createElement} from "react";
import {expect,it} from "vitest";
import {Reply} from "../app/ui/Reply";

const render = (text:string)=>renderToStaticMarkup(createElement(Reply,{text}));
it("renders readable lists, emphasis and fenced code",()=>{
 const html=render("**Plan**\n\n- item\n\n```python\nprint(42)\n```");
 expect(html).toContain("<strong>Plan</strong>");
 expect(html).toContain("<li>item</li>");
 expect(html).toContain('<pre><code class="language-python">print(42)');
});
it("never loads remote images or active HTML in replies",()=>{
 const html=render('![leak](https://example.org/pixel) [label](javascript:alert) <script>alert(1)</script>');
 expect(html).not.toMatch(/<img|<script|href=|src=/);
 expect(html).toContain("label");
});
