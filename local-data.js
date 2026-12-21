// local-data.js — 发布版（空表）。
// 本文件在发布构建时替换掉仓库里的 local-data.js（后者是本机工作区的真实研究数据）。
// 想给公开版带示例数据，改这里即可；格式与仓库 local-data.js 一致：
//   CURATED: { <case>: { note, routes: [{ title, summary, steps, cost, status, statusLabel, theory:[{name,ref}], evidence }] } }
//   BRIEFS:  { <case>: { <路线标题>: { question, recommend, confidence, oneLine, facts:[{k,v,src}], reasoning, options, counter, flips, physics, refs } } }
//   DECISION_BRIEFS: { <问题原文>: {...同上} }
//   ALIASES: { <case>: { <AI 路线标题>: <BRIEFS 里的路线标题> } }
export const CURATED = {}
export const BRIEFS = {}
export const DECISION_BRIEFS = {}
export const ALIASES = {}
