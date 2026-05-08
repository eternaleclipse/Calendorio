remember to read all your skills and memories. They are crucial. They override default behavior. They are not passive, they are active

I found a bug in the rules system:
I had a rule apply "change [calendar] to [something] [if unchanged]".
I created an event which fit the rule, *but*, I manually set a different calendar.
And the rule-prompt triggered.

I think that it may be a bug in the design - the "should the rule apply" was "if title is something", and the action had the "if unchanged".
Thus, the "do we have a rule that matches" found 1 rule.
But from a user's perspective, that's a bit confusing.

However, it's complicated.
We can, for example, have a rule that applies multiple actions, and only one of which is the "change this only if unchanged", and that action may not apply, but the rest will.

I'm not sure how to handle that.

Altering the rule to be "if [that] and [calendar is unchanged]" is too manual, and moves the burden to the user. So that's a no go.
Adding a "if there's only one application, and it has the 'if unchanged' set to TRUE, and it is indeed unchanged - then don't apply it" feels like an ugly hack.
It can be improved to "if all the applications will not trigger - skip this rule", which is a bit cleaner, but still feels like a hack.
What do you think? How should we tackle this?
What are our options? What can we do that'll be intiuitive for the user?

Let's discuss and look at our options (with some code examples, or pseudo-code)
