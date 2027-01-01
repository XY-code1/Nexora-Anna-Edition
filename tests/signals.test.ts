import {it,expect} from "vitest";
import {milestones,possibleChange,recommend} from "../app/ui/signals";
import {audit,confirm,createCandidate,reject,setAccess} from "../domain/lifecycle";
import {homeTopics} from "../domain/permissions";

const record=(summary:string)=>createCandidate({title:"Invisible",content:"Secret orchid",summary});
it("ranks exact matches above related themes and never uses withheld content",()=>{
 const rows=homeTopics([record("Python"),reject(record("Python")),confirm(record("Python")),
   setAccess(confirm(record("编程练习")),"summary-only"),
   setAccess(confirm(record("用户有Python学习计划及2027年的AI项目目标。")),"summary-only")]);
 expect(recommend("Python",rows).map(x=>x.match)).toEqual(["python",undefined]);
 expect(recommend("orchid",rows)).toEqual([]);
 expect(recommend("我的计划",rows)).toEqual([]);
 expect(recommend("Project 2027",rows)).toEqual([]);
});
it("requires a related, definite change rather than a question or hypothetical",()=>{
 const note="Python 2027";
 expect(possibleChange(note,"My Python goal is now 2028.")).toBe(true);
 expect(possibleChange(note,"Python 目标改到2028年")).toBe(true);
 for(const s of ["What if Python moved to 2028?","Python 目标可能改到2028年","Python is now 2027","Travel moved to 2028"])expect(possibleChange(note,s)).toBe(false);
});
it("keeps timelines free of access changes, private content and unrelated events",()=>{
 const log=[audit("a","memory.confirmed","user"),audit("a","access.changed","user"),
  audit("a","memory.updated","user",{proposal:"hidden"}),audit("b","memory.updated","user")];
 const steps=milestones(log,"a");
 expect(steps.map(s=>s.updated)).toEqual([false,true]);
 expect(JSON.stringify(steps)).not.toContain("hidden");
});

it("matches meaningful words in long English summary labels, not articles",()=>{
 const topics=homeTopics([setAccess(confirm(record("The user has a long-term goal to develop an AI Agent with Python.")),"summary-only")]);
 expect(recommend("For my Python goal",topics)[0]?.match).toBe("python");
 expect(recommend("What is the year?",topics)).toEqual([]);
 expect(recommend("orchid",topics)).toEqual([]);
});

import {earlierLine} from "../app/ui/signals";
it("suggests an older correction without the unrelated sentence or model reply",()=>{
 const turns=["Rename to Lumen. List variable","My test keyword is Plum. Reply OK only.","I am tired","What two things should you avoid?"].map(user=>({user,reply:"Secret"}));
 expect(earlierLine("What was my test keyword?",turns)).toBe("My test keyword is Plum");
 expect(earlierLine("What was my timer display name?",turns)).toBe("Rename to Lumen");
 expect(earlierLine("What secret?",turns)).toBeUndefined();
 expect(earlierLine("What was my test keyword?",turns.slice(0,3))).toBeUndefined();
 expect(earlierLine("What was my test keyword?",[...turns,...Array(4).fill({user:"other"})])).toBeUndefined();
});
it("does not conflate Python and JavaScript or common filler",()=>{
 const topics=homeTopics([setAccess(confirm(record("JavaScript project")),"summary-only")]);
 expect(recommend("Python project",topics)).toEqual([]);
 expect(recommend("Help with JavaScript",topics)[0]?.match).toBe("javascript");
});
it("selects the user correction instead of the later formatting instruction",()=>{
 const turns=["Rename to Lumen. List variable, new name, actual and test seconds only.","My test keyword is Plum. Reply OK only.","I am tired","What two things should you avoid?","Earlier quote: “My test keyword is Plum”"].map(user=>({user}));
 expect(earlierLine("What is my timer display name? If missing say Unknown.",turns)).toBe("Rename to Lumen");
 expect(earlierLine("What was my budget?",[{user:"Budget is 1.75."},...turns.slice(-2)])).toBe("Budget is 1.75");
});
