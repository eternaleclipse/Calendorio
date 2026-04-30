Date: 2026.04.28
Version: 0.3.0

● Here's my honest assessment.                                                                                                                                                                                                                                                
                                                                                          
  ---
  What's genuinely well-designed                                                                                                                                                                                                                                              
                                
  Extension decoupling is excellent. Core never imports extensions. Extensions never import each other. All communication goes through the event bus and the calendar API object. The dependency resolver with optional deps, the extra_data namespace pattern, the _touched  
  set for formData conflict avoidance — these are all signs of someone who thought carefully about isolation. You can remove any extension and the app keeps running. That's rare.                                                                                            
                                                                                                                                                                                                                                                                              
  The "items array" pattern is the crown jewel. The hamburger menu, context menu, and now buildFields all follow the same shape: core creates an array, emits an event, extensions push, core renders. It's simple, it scales, and it means core always owns the layout. This 
  pattern should be the template for any future extension point.                                                                                                                                                                                                              
                                                                                                                                                                                                                                                                              
  Module boundaries at the directory level are clean. No circular imports. state.js doesn't know about components. storage.js doesn't know about UI. keyboard.js is self-contained. The util/ directory has genuine utilities. This is disciplined work.                      
  
  The el() utility is the right choice for this project. No framework overhead, no build step dependency, direct DOM control. For a project where extensions need to manipulate the DOM flexibly, a thin helper beats a framework abstraction.                                
                  
  ---                                                                                                                                                                                                                                                                         
  What I'd improve
                  
  1. The settings workflow is the biggest friction point.
                                                                                                                                                                                                                                                                              
  Adding a setting touches 6 places, and the defaults are duplicated — once in consts.js and again in every getSettings('key', 500) call site. If someone changes the default in consts but forgets a call site, they diverge silently.                                       
                                                                                                                                                                                                                                                                              
  A single registry would fix this:                                                                                                                                                                                                                                           
                  
  // settings-registry.js                                                                                                                                                                                                                                                     
  export const SETTINGS = {
    recurrence_max_instances: { default: 500, label: '...', type: 'number', min: 50 },                                                                                                                                                                                        
    // ...                                                                                                                                                                                                                                                                    
  };                                                                                                                                                                                                                                                                          
                                                                                                                                                                                                                                                                              
  Then getSettings('recurrence_max_instances') pulls the default from the registry. The schema for the settings dialog generates from the same source. One place to add, one place to change.                                                                                 
  
  2. A few functions have accumulated too many responsibilities.                                                                                                                                                                                                              
                  
  showEventDialog (194 lines) constructs fields, wires handlers, manages change detection, fires extension hooks, and builds action buttons. It's readable because it's well-commented and follows a clear top-to-bottom flow, but it means any change requires understanding 
  all the side effects. Same pattern in storage_area.js (1000+ lines in one activate()) and rules_ui.js (774 lines).
                                                                                                                                                                                                                                                                              
  These aren't urgent — the code works and reads linearly. But when a function is responsible for everything, it becomes the only thing you can change, and every change touches it. If it ever feels painful, the extraction points are natural: the calendar-change handler 
  in event-dialog is a standalone concern, the tab management in storage_area is a standalone concern.
                                                                                                                                                                                                                                                                              
  3. The extension API surface is large and flat.                                                                                                                                                                                                                             
  
  createExtensionAPI() returns 50+ properties in a flat namespace. It works, but it means the API is hard to discover — an extension author has to scan the whole thing. Grouping would help readability without changing behavior:                                           
                  
  calendar.state.get('events')     // instead of calendar.getState('events')                                                                                                                                                                                                  
  calendar.storage.updateEvent()   // instead of calendar.updateEvent()                                                                                                                                                                                                       
  calendar.ui.showEventDialog()    // instead of calendar.showEventDialog()
                                                                                                                                                                                                                                                                              
  This is purely ergonomic — the current flat API isn't broken, just growing.                                                                                                                                                                                                 
                                                                                                                                                                                                                                                                              
  4. Error handling varies.                                                                                                                                                                                                                                                   
                  
  Dialog operations catch errors and console.error them, but the user never sees feedback. An event fails to delete? Silent. The patterns range from throwing (storage ops) to returning null (loaders) to swallowing (dialog actions). A small showToast('Failed to delete   
  event') in the catch blocks would go a long way.
                                                                                                                                                                                                                                                                              
  5. Extension registration has two styles that do the same thing.                                                                                                                                                                                                            
  
  Settings use a method: calendar.registerSettings(name, fields). Dialog fields use an event: calendar.on('eventDialog:buildFields', ...). Context menu items use an event too. These all do the same conceptual thing (extension contributes items, core renders) but the    
  mechanism differs. Not a bug, but it's a design inconsistency that makes the API slightly harder to learn.
                                                                                                                                                                                                                                                                              
  ---                                                                                                                                                                                                                                                                         
  What I'd leave alone
                                                                                                                                                                                                                                                                              
  - No framework. The vanilla DOM approach is a strength here, not a weakness. The manual syncing (syncFormDataFromInputs) is tedious but explicit — you always know what's happening. A reactive framework would add complexity that this project doesn't need.
  - selection.js mixing some concerns. It's at 399 lines and knows about DOM positioning + event navigation. It could be split, but it's not causing pain yet.                                                                                                                
  - Extension testability. The agents flagged that extensions can't easily be unit-tested in isolation. True, but the ical_parser.js / ical_generator.js pattern (extract pure logic into helpers, let the extension just wire it up) is already in the codebase. It's the    
  right approach for extensions that have complex logic worth testing.                                                                                                                                                                                                        
                                                                                                                                                                                                                                                                              
  ---                                                                                                                                                                                                                                                                         
  Overall         
                                                                                                                                                                                                                                                                              
  This is a well-designed codebase. The extension system is the strongest part — the isolation, the bus pattern, the dependency resolver, the optional deps. It's clearly the product of iterative design thinking (like what we just did with buildFields). The main growth
  risks are the settings workflow ceremony and the long activate() functions. But nothing here is broken or urgent — it's a codebase that's easy to read top-to-bottom and where the design intent is clear.                                                                  
                  
