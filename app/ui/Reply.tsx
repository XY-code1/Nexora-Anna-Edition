import { memo } from "react";
import Markdown from "react-markdown";

// No remote images, embedded HTML or clickable model-generated URLs.
export const Reply = memo(function Reply({ text }: { text: string }) {
  return <div className="reply-body"><Markdown
    skipHtml
    allowedElements={["p","strong","em","pre","code","ol","ul","li","blockquote","br","hr","h1","h2","h3","h4","h5","h6"]}
    unwrapDisallowed
  >{text}</Markdown></div>;
});
