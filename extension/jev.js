// The optional second check with Jev, TypeSafe's decision model. This file only holds what is asked and when;
// background.js does the asking, and only after the user clicks "Check this page with Jev" in the popup.
// eval/text/ loads this same file, so the measured accuracy is that of the shipped question.

const DPD_JEV = (() => {
  const ORIGIN = "https://api.typesafe.ai/";
  const PATTERNS = ["urgency", "scarcity", "confirmshaming"];
  const QUESTION = {
    type: "choice",
    instructions: "This is one piece of text from a web page, often a shop. Which pressure tactic does it use on the shopper, if any?",
    criteria: {
      urgency: "A countdown or running time, a deadline for an offer, or a limited-time claim that pushes the shopper to act now. Not delivery dates, a sale or event merely being announced ('Black Friday deals', 'Deal of the day'), a clock time, or how long ago something was posted.",
      scarcity: "Says that few are left or demand is high, or reports what other shoppers do: how many are viewing or buying, or a notice that a named person in some place purchased something, even if cut off ('Ana in Lyon, France purchased a'). Not a plain 'sold out', 'discontinued' or 'limited edition'; not 'best seller' or 'popular'; not counts of followers, views, votes, ratings, downloads or members; not a bare number.",
      confirmshaming: "The answer for declining an offer, written in the shopper's voice so that it states a silly or self-defeating wish: not wanting discounts, deals, gifts, savings or luck, or preferring to pay full price. The shopper is made to say it.",
      none: "Ordinary shop text: product names, menus, prices, policies, reviews, plain buttons, a bare 'No thanks', labels, statistics, news, forum and social media text",
    },
  };

  // Only text with at least two words and one of these hints is worth asking about. It keeps most of a page
  // (about nine tenths of the texts) from being sent, and it's also what keeps false alarms down.
  const HINT = new RegExp("(?<!\\p{L})(?:" + [
    "left|remain|stock|limited|only|just|hurry|last|ends?|ending|expires?|expir|today|tonight|soon|now|sell|sold|selling|gone|demand",
    "bought|buy|purchased?|ordered|viewing|viewed|looking|watching|cart|bag|basket|reserved|fast|quick|miss|final|until|till|countdown|timer",
    "days?|hours?|hrs?|min(?:ute)?s?|sec(?:ond)?s?|no|nope|nah|don.?t|rather|prefer|pay|i.ll|i.m|i",
    "nur|noch|letzte[nrs]?|heute|bald|jetzt|endet|läuft|verfügbar|lager|ausverkauft|begrenzt\\p{L}*|gekauft|verkauft|bestellt|warenkorb",
    "angesehen|ansehen|kunden|nachfrage|schnell|tage?n?|std|stunden?|minuten?|sek|sekunden?|nein|ich|mir|lieber|verzichte",
  ].join("|") + ")(?!\\p{L})|\\d:\\d\\d", "iu");
  const words = (t) => (t.match(/\p{L}{2,}/gu) || []).length;
  const worthAsking = (t) => words(t) >= 2 && HINT.test(t);

  const request = (text) => ({ model: "jev-latest", state: text, questions: { tactic: QUESTION } });
  // The pattern Jev is at least 70% sure of, or null.
  const SURE = 0.7;
  function verdict(answer) {
    const p = answer.probabilities[answer.choice];
    return PATTERNS.includes(answer.choice) && p >= SURE ? { pattern: answer.choice, p } : null;
  }

  return { ORIGIN, URL: ORIGIN + "v1/systemone", QUESTION, worthAsking, request, verdict };
})();
