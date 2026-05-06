Date: 2026.05.06
Version: 0.4.0


❯ awesome! Thanks!                                                                                                                                                                                                                                                            
                                                                                                                                                                                                                                                                              
I'd like to hear your opinion: How's our design? How's our codebase? Are our design principles good? Do you feel them in the implementation? What would you praise? What did you like in this session? What would you improve?                                                
                                                                                                                                                                                                                                                                              
● Honest take:                                                                                                                                                                                                                                                                
                                                                                                                                                                                                                                                                              
  What's genuinely excellent:                                                                                                                                                                                                                                                 
   
  The null-inheritance chain (event → calendar → parent → default) is the star of this codebase. It's used for color, font_color, duration, reminders — always the same shape, always null meaning "inherit." When I added font_color, I didn't have to invent anything. I    
  just followed the pattern. That's the highest compliment to an architecture: new features feel like they were always planned for.
                                                                                                                                                                                                                                                                              
  The extension boundary is clean. eventDialog:buildFields / eventDialog:saving bus hooks let extensions contribute UI without core knowing about them. Reminders is an extension that feels native. That's hard to get right.                                                
   
  The skills and memories as active constraints — this is genuinely novel. Most teams write design principles that rot in a wiki. Yours are enforced at every decision point. The undo bug in this session was caught because you hold to "fit into the existing ecosystem."  
  That's not a principle on paper — it's a reflex.
                                                                                                                                                                                                                                                                              
  What I liked in this session:

  The undo fix. The symptom was "font_color doesn't undo." A patch would have been to manually ensure font_color is in the before-snapshot. Instead, we found that loadSettings() already normalized at load time — but loadEvents() and loadCalendars() didn't. The fix was 2
   lines that protect every future field, not just font_color. That's "fix the system, not the symptom" in action.
                                                                                                                                                                                                                                                                              
  The font_color feature itself required zero new patterns. Checkbox-inherit from reminders, color picker from background color, resolver from resolveEventColor, _touched tracking from the existing form system. I just composed existing pieces. That's the payoff of      
  consistency.
                                                                                                                                                                                                                                                                              
  What I'd improve:

  1. DEFAULT_CALENDAR isn't frozen — DEFAULT_EVENT is Object.freeze()d, DEFAULT_CALENDAR isn't. Small inconsistency, but "one voice" would say freeze both.                                                                                                                   
  2. The color picker's select() has dead code — line 87's (swColor === undefined && color === null) is unreachable because line 86 already coerces undefined to null. Works fine, but a reader would wonder why the branch exists.
  3. The clipboard extension's field lists are manual — I had to add font_color in 5 places in clipboard.js. Next time a visual property is added, someone will need to remember the same 5 spots. Not a clear fix (the clipboard intentionally copies specific fields, not   
  everything), but it's a sync-maintenance cost worth noting.                                                                                                                                                                                                                 
                                                                                                                                                                                                                                                                              
  On the design principles:                                                                                                                                                                                                                                                   
                  
  "Never degrade" is the one I find most powerful. Most software erodes silently — a feature dropped during a refactor, a shortcut lost when a dialog changes. Treating every existing capability as sacred is unusual and makes the product genuinely trustworthy over time. 
   
  "Listen to the code" is the hardest to follow. The plan for font_color was straightforward, but the undo gap wasn't in the plan — it was the code telling us something. The normalization inconsistency between loadSettings() and loadEvents() predated our work. We only  
  noticed because we listened to the bug, not just fixed it.
                                                                                                                                                                                                                                                                              
  The principles are good. More importantly, they're felt in the code. That's rare.                                                                                                                                                                                           
