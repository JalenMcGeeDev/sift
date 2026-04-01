/**
 * Seed 100 diverse finds into the database.
 * Run: npx ts-node scripts/seed-100-finds.ts
 * Or paste the JSON body into a Supabase REST call.
 */

const finds = [
  // ── SCIENCE (12) ──────────────────────────────────────────
  {
    title: "The Universe Is Not Locally Real — Nobel Prize in Physics 2022",
    url: "https://www.scientificamerican.com/article/the-universe-is-not-locally-real-and-the-physics-nobel-prize-honored-one-who-proved-it/",
    content_type: "article",
    source_name: "Scientific American",
    category: "science",
    prompts: ["What does 'not locally real' even mean to you in everyday terms?", "If reality doesn't exist until observed, how does that change how you think about consciousness?", "What's the most mind-bending implication of this for you personally?"],
    webview_verified: true
  },
  {
    title: "The Largest Organism on Earth Is Dying",
    url: "https://www.nationalgeographic.com/environment/article/pando-worlds-largest-organism-is-dying",
    content_type: "article",
    source_name: "National Geographic",
    category: "science",
    prompts: ["Did you know a single organism could be this massive? What surprised you most?", "Should we prioritize saving ancient organisms like Pando over newer ecosystems?", "What does it say about us that most people have never heard of the largest living thing on Earth?"],
    webview_verified: true
  },
  {
    title: "Why Do We Dream? A New Theory Suggests It's Not What You Think",
    url: "https://en.wikipedia.org/wiki/Overfitted_brain_hypothesis",
    content_type: "article",
    source_name: "Wikipedia",
    category: "science",
    prompts: ["Does the 'overfitted brain' idea match your experience with dreams?", "If dreams are basically your brain's way of preventing overfitting, what does that say about recurring nightmares?", "Would you want to stop dreaming if you could? Why or why not?"],
    webview_verified: true
  },
  {
    title: "What If the Sun Disappeared?",
    url: "https://www.youtube.com/watch?v=rltpH6ck2Kc",
    content_type: "video",
    source_name: "Kurzgesagt",
    category: "science",
    prompts: ["Which consequence of the sun vanishing surprised you the most?", "How long do you think humanity could actually survive without the sun?", "Does thinking about cosmic-scale disasters change how you feel about everyday worries?"],
    webview_verified: true
  },
  {
    title: "The Bizarre Behavior of Rotating Bodies",
    url: "https://www.youtube.com/watch?v=1VPfZ_XzisU",
    content_type: "video",
    source_name: "Veritasium",
    category: "science",
    prompts: ["Did the tennis racket theorem blow your mind or did you see it coming?", "Why do you think this phenomenon was kept as a Soviet space secret?", "Can you think of other everyday physics that's actually deeply weird?"],
    webview_verified: true
  },
  {
    title: "The Map of Mathematics",
    url: "https://www.youtube.com/watch?v=OmJ-4B-mS-Y",
    content_type: "video",
    source_name: "3Blue1Brown",
    category: "science",
    prompts: ["Which branch of math do you wish you understood better?", "Did seeing how all the branches connect change how you think about math?", "Is math discovered or invented? This video probably pushed you one way or the other."],
    webview_verified: true
  },
  {
    title: "The Strange Science of Why We Like Certain Music",
    url: "https://en.wikipedia.org/wiki/Music_psychology",
    content_type: "article",
    source_name: "Wikipedia",
    category: "science",
    prompts: ["Do you think your music taste says something deep about your personality?", "Is there a song that hits you emotionally every time and you can't explain why?", "Should we be worried about algorithms shaping our musical preferences?"],
    webview_verified: true
  },
  {
    title: "Radiolab: The Loneliest Whale in the World",
    url: "https://radiolab.org/podcast/252-whales",
    content_type: "podcast",
    source_name: "Radiolab",
    category: "science",
    prompts: ["Why do you think the story of the 52-hertz whale resonates with so many people?", "Is it projection to feel sad for an animal we can't really understand?", "Have you ever felt like you were 'broadcasting on the wrong frequency' in your own life?"],
    webview_verified: true
  },
  {
    title: "CRISPR Babies: When Science Outpaces Ethics",
    url: "https://en.wikipedia.org/wiki/He_Jiankui_affair",
    content_type: "article",
    source_name: "Wikipedia",
    category: "science",
    prompts: ["Where would you personally draw the line on editing human genes?", "Was He Jiankui a rogue scientist or just ahead of his time?", "If you could eliminate one genetic disease from your family line, would you?"],
    webview_verified: true
  },
  {
    title: "Why Gravity Is NOT a Force",
    url: "https://www.youtube.com/watch?v=XRr1kaXKBsU",
    content_type: "video",
    source_name: "Veritasium",
    category: "science",
    prompts: ["Did this actually change how you understand gravity, or are you more confused now?", "Why do you think schools still teach gravity as a force if it technically isn't one?", "What other 'facts' from school do you suspect are oversimplified?"],
    webview_verified: true
  },
  {
    title: "The Fermi Paradox — Where Are All The Aliens?",
    url: "https://www.youtube.com/watch?v=sNhhvQGsMEc",
    content_type: "video",
    source_name: "Kurzgesagt",
    category: "science",
    prompts: ["Which solution to the Fermi Paradox do you find most convincing?", "Would you actually want aliens to make contact? Be honest.", "Is the Great Filter ahead of us or behind us?"],
    webview_verified: true
  },
  {
    title: "How Your Gut Bacteria Control Your Mind",
    url: "https://en.wikipedia.org/wiki/Gut%E2%80%93brain_axis",
    content_type: "article",
    source_name: "Wikipedia",
    category: "science",
    prompts: ["Does knowing your gut bacteria influence your mood change how you think about free will?", "Have you ever noticed your mental state shift based on what you ate?", "Is 'gut feeling' more literal than we thought?"],
    webview_verified: true
  },

  // ── TECHNOLOGY (12) ───────────────────────────────────────
  {
    title: "The AI Mirror: How Language Models Are Reflecting Us Back",
    url: "https://aeon.co/essays/the-ai-mirror-test-can-machines-ever-truly-know-themselves",
    content_type: "article",
    source_name: "Aeon",
    category: "technology",
    prompts: ["Do you think AI is actually intelligent or just very good at patterns?", "What's the creepiest interaction you've had with an AI?", "If AI is a mirror of humanity, what does it say about us that we keep trying to make it human?"],
    webview_verified: true
  },
  {
    title: "The Internet Could Be So Good. We Just Keep Ruining It.",
    url: "https://www.theverge.com/2023/8/14/23829209/internet-enshittification-google-facebook-amazon",
    content_type: "article",
    source_name: "The Verge",
    category: "technology",
    prompts: ["Do you feel the internet has gotten worse in your lifetime? When did it peak?", "Is enshittification inevitable or could a platform actually resist it?", "What would your ideal internet look like?"],
    webview_verified: true
  },
  {
    title: "The Entire History of the Internet in 10 Minutes",
    url: "https://www.youtube.com/watch?v=rsfKSJlDH3Q",
    content_type: "video",
    source_name: "TED",
    category: "technology",
    prompts: ["What moment in internet history do you think was the real turning point?", "Would early internet pioneers be proud or horrified by what we've built?", "What do you think the internet looks like in 20 years?"],
    webview_verified: true
  },
  {
    title: "Why You Should Care About Right to Repair",
    url: "https://en.wikipedia.org/wiki/Right_to_repair",
    content_type: "article",
    source_name: "Wikipedia",
    category: "technology",
    prompts: ["Have you ever been frustrated that you couldn't fix something you own?", "Should companies be legally required to let you repair their products?", "Is planned obsolescence evil or just good business?"],
    webview_verified: true
  },
  {
    title: "The Social Dilemma: How Social Media Rewires Your Brain",
    url: "https://en.wikipedia.org/wiki/The_Social_Dilemma",
    content_type: "article",
    source_name: "Wikipedia",
    category: "technology",
    prompts: ["Have you changed your social media habits after learning about how it's designed?", "Is it possible to use social media healthily, or is the game rigged?", "Which platform do you think is the worst for mental health and why?"],
    webview_verified: true
  },
  {
    title: "How Blockchain Actually Works",
    url: "https://www.youtube.com/watch?v=SSo_EIwHSd4",
    content_type: "video",
    source_name: "3Blue1Brown",
    category: "technology",
    prompts: ["Did this actually make blockchain click for you?", "Do you think crypto will matter in 10 years or is it a fad?", "What problem do you think blockchain is actually best at solving?"],
    webview_verified: true
  },
  {
    title: "The Wild Story of How GPS Was Invented",
    url: "https://en.wikipedia.org/wiki/Global_Positioning_System",
    content_type: "article",
    source_name: "Wikipedia",
    category: "technology",
    prompts: ["Could you survive a week without GPS? Seriously?", "Does it bother you that the US military controls the satellites your phone depends on?", "What's the most underrated technology that we all take for granted?"],
    webview_verified: true
  },
  {
    title: "The Dark Forest Theory of the Internet",
    url: "https://onezero.medium.com/the-dark-forest-theory-of-the-internet-7dc3e68a7cb1",
    content_type: "article",
    source_name: "OneZero",
    category: "technology",
    prompts: ["Have you retreated to 'dark forest' spaces online like group chats or private accounts?", "Is the public internet dying? Should we care?", "What's lost when everyone moves to private spaces?"],
    webview_verified: true
  },
  {
    title: "How One Line of Code Crashed the Internet",
    url: "https://en.wikipedia.org/wiki/Log4Shell",
    content_type: "article",
    source_name: "Wikipedia",
    category: "technology",
    prompts: ["Does it scare you that critical infrastructure runs on code maintained by volunteers?", "Should open source developers be compensated by the companies that depend on their work?", "What's the digital equivalent of a 'building inspector' and why don't we have one?"],
    webview_verified: true
  },
  {
    title: "Why Electronic Voting Is Still a Bad Idea",
    url: "https://www.youtube.com/watch?v=LkH2r-sNjQs",
    content_type: "video",
    source_name: "Computerphile",
    category: "technology",
    prompts: ["Were you surprised that electronic voting is actually less secure than paper?", "Why do you think people assume digital = better?", "What other areas of life should resist going digital?"],
    webview_verified: true
  },
  {
    title: "Your Car Is Spying on You",
    url: "https://themarkup.org/the-breakdown/2024/09/12/your-car-knows-where-you-go",
    content_type: "article",
    source_name: "The Markup",
    category: "technology",
    prompts: ["Did you know your car was collecting this much data? Does it change anything for you?", "At what point does convenience become surveillance?", "Would you pay more for a car that doesn't track you?"],
    webview_verified: true
  },
  {
    title: "The Attention Economy Is Eating Us Alive",
    url: "https://en.wikipedia.org/wiki/Attention_economy",
    content_type: "article",
    source_name: "Wikipedia",
    category: "technology",
    prompts: ["How much of your daily attention do you feel is genuinely yours vs. hijacked?", "Is attention the new currency, and are we all broke?", "What's one thing you'd do differently if you got back 2 hours of attention per day?"],
    webview_verified: true
  },

  // ── CULTURE (10) ──────────────────────────────────────────
  {
    title: "The Rise of 'Third Places' — And Why We Desperately Need Them",
    url: "https://en.wikipedia.org/wiki/Third_place",
    content_type: "article",
    source_name: "Wikipedia",
    category: "culture",
    prompts: ["Do you have a third place? What is it?", "Why do you think third places are disappearing?", "Is the internet a third place or just a bad substitute for one?"],
    webview_verified: true
  },
  {
    title: "How K-Pop Conquered the World",
    url: "https://www.youtube.com/watch?v=J8LxORztUWY",
    content_type: "video",
    source_name: "Vox",
    category: "culture",
    prompts: ["Why do you think K-pop specifically broke through globally when other genres haven't?", "Is the K-pop training system inspiring or exploitative?", "Has a cultural export from another country ever genuinely changed your taste?"],
    webview_verified: true
  },
  {
    title: "Why Do Americans Work So Much?",
    url: "https://en.wikipedia.org/wiki/Workaholic",
    content_type: "article",
    source_name: "Wikipedia",
    category: "culture",
    prompts: ["Do you feel guilty when you're not being productive? Where does that come from?",  "Is hustle culture dying or just rebranding?", "What would you actually do with a 4-day work week?"],
    webview_verified: true
  },
  {
    title: "The Psychology of Why We Love True Crime",
    url: "https://en.wikipedia.org/wiki/True_crime",
    content_type: "article",
    source_name: "Wikipedia",
    category: "culture",
    prompts: ["Be honest — why are you drawn to true crime content?", "Is there something ethically weird about consuming real tragedies as entertainment?", "Do true crime podcasts actually help solve cases or just satisfy morbid curiosity?"],
    webview_verified: true
  },
  {
    title: "Why Is Everyone So Lonely?",
    url: "https://www.youtube.com/watch?v=m2eyq9qTOQY",
    content_type: "video",
    source_name: "Kurzgesagt",
    category: "culture",
    prompts: ["Do you feel lonelier now than you did 5 years ago?", "Is social media making loneliness worse or just making it more visible?", "What's the last time you made a genuine new friend as an adult?"],
    webview_verified: true
  },
  {
    title: "The Death of the Mall and What It Means for America",
    url: "https://en.wikipedia.org/wiki/Dead_mall",
    content_type: "article",
    source_name: "Wikipedia",
    category: "culture",
    prompts: ["Do you have nostalgia for malls or good riddance?", "What replaced the mall as a social gathering space? Or has nothing replaced it?", "Is online shopping actually better, or did we just give up on something we needed?"],
    webview_verified: true
  },
  {
    title: "How Nostalgia Became a Political Tool",
    url: "https://aeon.co/essays/how-nostalgia-became-a-weapon-in-politics",
    content_type: "article",
    source_name: "Aeon",
    category: "culture",
    prompts: ["What era do you feel nostalgic for? Is your nostalgia accurate?", "Why is 'make things like they used to be' such a powerful political message?", "Can nostalgia ever be healthy, or is it always a trap?"],
    webview_verified: true
  },
  {
    title: "Why Do All New Cars Look the Same?",
    url: "https://www.youtube.com/watch?v=06BFsQ_28Co",
    content_type: "video",
    source_name: "Vox",
    category: "culture",
    prompts: ["Had you noticed this trend before watching? Can you unsee it now?", "Is design convergence inevitable when safety regulations tighten?", "What product category do you think has lost the most personality over time?"],
    webview_verified: true
  },
  {
    title: "The Surprising History of Tipping in America",
    url: "https://en.wikipedia.org/wiki/Tipping_in_the_United_States",
    content_type: "article",
    source_name: "Wikipedia",
    category: "culture",
    prompts: ["Should tipping be abolished? What would you replace it with?", "Has tip creep changed your dining habits?", "Why do you think America clings to tipping when most countries don't?"],
    webview_verified: true
  },
  {
    title: "The Paradox of Choice: Why More Is Less",
    url: "https://en.wikipedia.org/wiki/The_Paradox_of_Choice",
    content_type: "article",
    source_name: "Wikipedia",
    category: "culture",
    prompts: ["Do you feel paralyzed by too many options? Where does this hit hardest?", "Is curation the answer to choice overload, or does it just hide the problem?", "Would you be happier with fewer choices in your daily life?"],
    webview_verified: true
  },

  // ── PHILOSOPHY (10) ───────────────────────────────────────
  {
    title: "The Ship of Theseus: When Are You No Longer You?",
    url: "https://en.wikipedia.org/wiki/Ship_of_Theseus",
    content_type: "article",
    source_name: "Wikipedia",
    category: "philosophy",
    prompts: ["Are you the same person you were 10 years ago? What makes you 'you'?", "If we could replace every organ in your body, would you still be you?", "Does this paradox matter practically, or is it just a fun thought experiment?"],
    webview_verified: true
  },
  {
    title: "Simone de Beauvoir and the Ethics of Ambiguity",
    url: "https://aeon.co/essays/simone-de-beauvoir-and-the-political-power-of-ambiguity",
    content_type: "article",
    source_name: "Aeon",
    category: "philosophy",
    prompts: ["Does embracing ambiguity feel freeing or terrifying to you?", "Is it possible to be truly authentic in a world that constantly tells you who to be?", "How do you handle situations where there's genuinely no right answer?"],
    webview_verified: true
  },
  {
    title: "The Trolley Problem and Why It Actually Matters",
    url: "https://en.wikipedia.org/wiki/Trolley_problem",
    content_type: "article",
    source_name: "Wikipedia",
    category: "philosophy",
    prompts: ["Would you pull the lever? Be honest — don't give the 'right' answer.", "Self-driving cars face trolley problems in real life. Who should program those decisions?", "Is there a meaningful difference between doing harm and allowing harm?"],
    webview_verified: true
  },
  {
    title: "What Is Stoicism and Why Is Everyone Obsessed With It?",
    url: "https://en.wikipedia.org/wiki/Stoicism",
    content_type: "article",
    source_name: "Wikipedia",
    category: "philosophy",
    prompts: ["Have you tried applying Stoic ideas in your own life? Did they work?", "Is modern Stoicism just emotional suppression with better branding?", "Which Stoic idea do you find most useful day-to-day?"],
    webview_verified: true
  },
  {
    title: "The Absurdity of Life: Albert Camus and The Myth of Sisyphus",
    url: "https://en.wikipedia.org/wiki/The_Myth_of_Sisyphus",
    content_type: "article",
    source_name: "Wikipedia",
    category: "philosophy",
    prompts: ["Can you imagine Sisyphus happy? Can you imagine yourself happy doing meaningless work?", "Is finding meaning in a meaningless universe brave or delusional?", "What's your personal 'boulder' that you keep pushing uphill?"],
    webview_verified: true
  },
  {
    title: "Michael Sandel: The Tyranny of Merit",
    url: "https://www.youtube.com/watch?v=Qewckuxa9hw",
    content_type: "video",
    source_name: "TED",
    category: "philosophy",
    prompts: ["Do you believe you earned your successes, or was luck a bigger factor than you admit?", "Is meritocracy a myth? If so, what should replace it?", "How does 'you deserve what you get' thinking affect how we treat people who are struggling?"],
    webview_verified: true
  },
  {
    title: "The Experience Machine: Would You Plug In?",
    url: "https://en.wikipedia.org/wiki/Experience_machine",
    content_type: "article",
    source_name: "Wikipedia",
    category: "philosophy",
    prompts: ["Honestly, would you plug into the experience machine? No judgment.", "What does your answer say about what you actually value — experience or reality?", "Are we already kind of plugged in with social media and entertainment?"],
    webview_verified: true
  },
  {
    title: "Hannah Arendt and the Banality of Evil",
    url: "https://aeon.co/essays/what-did-hannah-arendt-really-mean-by-the-banality-of-evil",
    content_type: "article",
    source_name: "Aeon",
    category: "philosophy",
    prompts: ["Is 'just following orders' ever a valid excuse?", "Could you become complicit in something terrible without realizing it?", "Where do you see 'banal evil' in everyday modern life?"],
    webview_verified: true
  },
  {
    title: "Free Will: Do You Actually Have It?",
    url: "https://en.wikipedia.org/wiki/Free_will",
    content_type: "article",
    source_name: "Wikipedia",
    category: "philosophy",
    prompts: ["If free will is an illusion, should we still punish people for crimes?", "Does it feel like you chose to read this, or was it determined by prior causes?", "Would society collapse if everyone stopped believing in free will?"],
    webview_verified: true
  },
  {
    title: "Peter Singer: The Drowning Child Argument",
    url: "https://en.wikipedia.org/wiki/Famine,_Affluence,_and_Morality",
    content_type: "article",
    source_name: "Wikipedia",
    category: "philosophy",
    prompts: ["If you'd save a drowning child, why don't you donate more to save distant children?", "Is Singer right that distance shouldn't matter morally? Why does it feel different?", "Where do you personally draw the line on how much you owe strangers?"],
    webview_verified: true
  },

  // ── DESIGN (8) ────────────────────────────────────────────
  {
    title: "The Design of Everyday Things: Why Doors Are So Confusing",
    url: "https://en.wikipedia.org/wiki/The_Design_of_Everyday_Things",
    content_type: "article",
    source_name: "Wikipedia",
    category: "design",
    prompts: ["What's a piece of bad design that frustrates you daily?", "Should users blame themselves or the designer when something is confusing?", "Has learning about 'Norman doors' ruined doors for you forever?"],
    webview_verified: true
  },
  {
    title: "Why City Design Is Literally Killing Us",
    url: "https://www.youtube.com/watch?v=uxykI30fS54",
    content_type: "video",
    source_name: "Vox",
    category: "design",
    prompts: ["Does your city feel designed for cars or for people?", "Would you give up your car if your city was designed for walking?", "Why do you think car-centric design keeps winning even when we know it's harmful?"],
    webview_verified: true
  },
  {
    title: "The Brutal Beauty of Brutalist Architecture",
    url: "https://en.wikipedia.org/wiki/Brutalist_architecture",
    content_type: "article",
    source_name: "Wikipedia",
    category: "design",
    prompts: ["Do you find brutalist buildings beautiful or oppressive?", "Why do you think brutalism is having a comeback right now?", "Should ugly buildings be preserved as cultural heritage?"],
    webview_verified: true
  },
  {
    title: "How Japan Designs Cities for Walking",
    url: "https://www.youtube.com/watch?v=lsGLLEbUYF4",
    content_type: "video",
    source_name: "Wendover Productions",
    category: "design",
    prompts: ["What's the most walkable city you've ever visited? What made it work?", "Could Japanese urban planning principles work in your city?", "Is walkability a luxury or should it be a right?"],
    webview_verified: true
  },
  {
    title: "The Hidden Psychology of Color in Design",
    url: "https://en.wikipedia.org/wiki/Color_psychology",
    content_type: "article",
    source_name: "Wikipedia",
    category: "design",
    prompts: ["Have you ever bought something partly because of its color? Be honest.", "Do you think color psychology is real science or just marketing mythology?", "What color makes you feel calm? Does that match what the research says?"],
    webview_verified: true
  },
  {
    title: "99% Invisible: The Worst Volume Knob in the World",
    url: "https://99percentinvisible.org/episode/the-worst-volume-knob/",
    content_type: "podcast",
    source_name: "99% Invisible",
    category: "design",
    prompts: ["What's the worst-designed everyday object you own?", "Should designers prioritize aesthetics or usability when they conflict?", "Have you ever kept using something badly designed just because you're used to it?"],
    webview_verified: true
  },
  {
    title: "Why All Airports Feel the Same Now",
    url: "https://en.wikipedia.org/wiki/Non-place",
    content_type: "article",
    source_name: "Wikipedia",
    category: "design",
    prompts: ["Do you find generic airport design comforting or depressing?", "What's a 'non-place' that you actually enjoy spending time in?", "Is there value in places having no identity, or should everywhere feel distinct?"],
    webview_verified: true
  },
  {
    title: "The UX of LEGO: Building Instructions as Design Masterclass",
    url: "https://www.youtube.com/watch?v=VFyaoMkZGzs",
    content_type: "video",
    source_name: "CrashCourse",
    category: "design",
    prompts: ["What's the best instruction manual you've ever used?", "Why is IKEA so bad at instructions when LEGO is so good?", "Should more software be designed like LEGO instructions — one step at a time?"],
    webview_verified: true
  },

  // ── POLITICS (8) ──────────────────────────────────────────
  {
    title: "Gerrymandering: How Politicians Choose Their Voters",
    url: "https://en.wikipedia.org/wiki/Gerrymandering",
    content_type: "article",
    source_name: "Wikipedia",
    category: "politics",
    prompts: ["Should district lines be drawn by algorithms instead of politicians?", "Is gerrymandering a bug in democracy or a feature that both parties exploit?", "Would you care about gerrymandering if it benefited your preferred party?"],
    webview_verified: true
  },
  {
    title: "Why Democracies Fail: Lessons from Ancient Rome",
    url: "https://en.wikipedia.org/wiki/Fall_of_the_Roman_Republic",
    content_type: "article",
    source_name: "Wikipedia",
    category: "politics",
    prompts: ["Which parallel between Rome's fall and modern democracy worries you most?", "Is democratic decline inevitable or preventable?", "What would you sacrifice to preserve democracy — comfort, efficiency, speed?"],
    webview_verified: true
  },
  {
    title: "How Ranked Choice Voting Could Fix Elections",
    url: "https://en.wikipedia.org/wiki/Ranked-choice_voting",
    content_type: "article",
    source_name: "Wikipedia",
    category: "politics",
    prompts: ["Would ranked choice voting actually reduce political polarization?", "Why do you think the two major parties both oppose it?", "Would you vote differently if ranked choice was the norm?"],
    webview_verified: true
  },
  {
    title: "The Overton Window: How the Unthinkable Becomes Policy",
    url: "https://en.wikipedia.org/wiki/Overton_window",
    content_type: "article",
    source_name: "Wikipedia",
    category: "politics",
    prompts: ["What idea has moved through the Overton window in your lifetime?", "Can the window be pushed intentionally, or does it just shift on its own?", "Is there something currently 'unthinkable' that you think will be mainstream in 10 years?"],
    webview_verified: true
  },
  {
    title: "How Singapore Built a Government That Actually Works",
    url: "https://en.wikipedia.org/wiki/Politics_of_Singapore",
    content_type: "article",
    source_name: "Wikipedia",
    category: "politics",
    prompts: ["Would you trade some personal freedoms for a highly competent government?", "Can Singapore's model work in larger, more diverse countries?", "What do you think your country could learn from Singapore?"],
    webview_verified: true
  },
  {
    title: "Why Nations Fail: The Origins of Power, Prosperity, and Poverty",
    url: "https://en.wikipedia.org/wiki/Why_Nations_Fail",
    content_type: "article",
    source_name: "Wikipedia",
    category: "politics",
    prompts: ["Do you buy the argument that institutions matter more than geography or culture?", "Is your country's success mostly a result of good institutions or good luck?", "Can a country with extractive institutions ever reform from within?"],
    webview_verified: true
  },
  {
    title: "What Happens When You Decriminalize All Drugs",
    url: "https://en.wikipedia.org/wiki/Drug_policy_of_Portugal",
    content_type: "article",
    source_name: "Wikipedia",
    category: "politics",
    prompts: ["Were you surprised by Portugal's results?", "Could this approach work in your country? What would be different?", "Is drug addiction a crime or a health issue? Does your gut and your brain give different answers?"],
    webview_verified: true
  },
  {
    title: "How Misinformation Spreads — and Why We Fall For It",
    url: "https://www.youtube.com/watch?v=nknYtlOvaQ0",
    content_type: "video",
    source_name: "TED",
    category: "politics",
    prompts: ["Have you ever shared something online that turned out to be false?", "Should platforms be responsible for fact-checking, or is that censorship?", "Why is misinformation more appealing than the truth?"],
    webview_verified: true
  },

  // ── HEALTH (8) ────────────────────────────────────────────
  {
    title: "Why We Sleep: The Science of Sleep Deprivation",
    url: "https://en.wikipedia.org/wiki/Why_We_Sleep",
    content_type: "article",
    source_name: "Wikipedia",
    category: "health",
    prompts: ["How many hours do you actually sleep? Did this make you want to change that?", "Is sleep the most underrated health intervention?", "Should workplaces and schools start later to align with sleep science?"],
    webview_verified: true
  },
  {
    title: "The Science of Habit Formation",
    url: "https://en.wikipedia.org/wiki/Habit",
    content_type: "article",
    source_name: "Wikipedia",
    category: "health",
    prompts: ["What's one habit you've successfully built? What made it stick?", "Is willpower overrated compared to environment design?", "What bad habit have you given up trying to break?"],
    webview_verified: true
  },
  {
    title: "Ultra-Processed Food: The New Smoking?",
    url: "https://en.wikipedia.org/wiki/Ultra-processed_food",
    content_type: "article",
    source_name: "Wikipedia",
    category: "health",
    prompts: ["Did you check how much ultra-processed food is in your kitchen after reading this?", "Is blaming food companies fair, or is personal responsibility the answer?", "Should ultra-processed food carry warning labels like cigarettes?"],
    webview_verified: true
  },
  {
    title: "The Link Between Exercise and Mental Health",
    url: "https://en.wikipedia.org/wiki/Neurobiological_effects_of_physical_exercise",
    content_type: "article",
    source_name: "Wikipedia",
    category: "health",
    prompts: ["Does exercise noticeably affect your mental health?", "Should doctors prescribe exercise before medication for mild depression?", "Why is something so clearly good for us so hard to do consistently?"],
    webview_verified: true
  },
  {
    title: "Huberman Lab: The Science of Cold Exposure",
    url: "https://www.youtube.com/watch?v=pq6WHJzOkno",
    content_type: "video",
    source_name: "Huberman Lab",
    category: "health",
    prompts: ["Have you tried cold plunges or cold showers? What was your experience?", "Is the cold exposure trend backed by solid science or mostly hype?", "Would you do something uncomfortable daily if you knew it was good for you?"],
    webview_verified: true
  },
  {
    title: "The Longevity Paradox: Why Some People Live to 100",
    url: "https://en.wikipedia.org/wiki/Blue_zone",
    content_type: "article",
    source_name: "Wikipedia",
    category: "health",
    prompts: ["Which blue zone habit could you actually adopt?", "Is the secret to longevity community, diet, or just genes?", "Would you want to live to 100 if it meant radically changing your lifestyle today?"],
    webview_verified: true
  },
  {
    title: "The Hidden Epidemic of Chronic Loneliness",
    url: "https://en.wikipedia.org/wiki/Loneliness",
    content_type: "article",
    source_name: "Wikipedia",
    category: "health",
    prompts: ["Is loneliness a personal problem or a societal one?", "What's the difference between being alone and being lonely?", "What's one thing that's helped you feel less lonely?"],
    webview_verified: true
  },
  {
    title: "Breathwork: Hype or Health Revolution?",
    url: "https://en.wikipedia.org/wiki/Breathwork",
    content_type: "article",
    source_name: "Wikipedia",
    category: "health",
    prompts: ["Have you ever tried controlled breathwork? What happened?", "Is it wild that we've been breathing wrong this whole time?", "Where's the line between evidence-based wellness and pseudoscience?"],
    webview_verified: true
  },

  // ── HISTORY (8) ───────────────────────────────────────────
  {
    title: "The Library of Alexandria: What Was Really Lost",
    url: "https://en.wikipedia.org/wiki/Library_of_Alexandria",
    content_type: "article",
    source_name: "Wikipedia",
    category: "history",
    prompts: ["How different would the world be if the Library had survived?", "What's our modern equivalent of the Library of Alexandria? Could we lose it?", "Is the narrative of one catastrophic loss accurate, or is it more complicated?"],
    webview_verified: true
  },
  {
    title: "The Fall of Constantinople Changed Everything",
    url: "https://en.wikipedia.org/wiki/Fall_of_Constantinople",
    content_type: "article",
    source_name: "Wikipedia",
    category: "history",
    prompts: ["What surprised you most about how Constantinople fell?", "How different would Europe be if Constantinople had held?", "Is there a modern city whose fall would have a similar cascading effect?"],
    webview_verified: true
  },
  {
    title: "How the Printing Press Changed the World",
    url: "https://en.wikipedia.org/wiki/Printing_press",
    content_type: "article",
    source_name: "Wikipedia",
    category: "history",
    prompts: ["What's the modern equivalent of the printing press?", "Did the printing press cause more good or more chaos in the short term?", "If Gutenberg could see the internet, would he be proud?"],
    webview_verified: true
  },
  {
    title: "The Real Story Behind the Samurai",
    url: "https://en.wikipedia.org/wiki/Samurai",
    content_type: "article",
    source_name: "Wikipedia",
    category: "history",
    prompts: ["How different is the real history from what movies show?", "Is bushido a real historical code or mostly a later invention?", "What modern group has the most samurai-like code of conduct?"],
    webview_verified: true
  },
  {
    title: "How the Silk Road Connected the Ancient World",
    url: "https://en.wikipedia.org/wiki/Silk_Road",
    content_type: "article",
    source_name: "Wikipedia",
    category: "history",
    prompts: ["What surprised you most about what was traded on the Silk Road?", "Is globalization new, or have we always been connected?", "What modern trade route has the most Silk Road energy?"],
    webview_verified: true
  },
  {
    title: "The Haitian Revolution: The Only Successful Slave Revolt",
    url: "https://en.wikipedia.org/wiki/Haitian_Revolution",
    content_type: "article",
    source_name: "Wikipedia",
    category: "history",
    prompts: ["Why isn't the Haitian Revolution taught alongside the American and French Revolutions?", "What consequences did Haiti face for daring to be free?", "Does knowing this history change how you think about Haiti today?"],
    webview_verified: true
  },
  {
    title: "How the Cold War Shaped Everything",
    url: "https://www.youtube.com/watch?v=I79TpDe3t2g",
    content_type: "video",
    source_name: "CrashCourse",
    category: "history",
    prompts: ["Which Cold War legacy do you think still affects your daily life most?", "Was the Cold War inevitable or could it have been avoided?", "Are we in a new Cold War now?"],
    webview_verified: true
  },
  {
    title: "The Forgotten Pandemic of 1918",
    url: "https://en.wikipedia.org/wiki/Spanish_flu",
    content_type: "article",
    source_name: "Wikipedia",
    category: "history",
    prompts: ["Why was the 1918 flu so 'forgotten' before COVID?", "What parallels between 1918 and 2020 surprised you most?", "Do you think we'll forget COVID in 100 years too?"],
    webview_verified: true
  },

  // ── ART (8) ───────────────────────────────────────────────
  {
    title: "Why Is the Mona Lisa So Famous?",
    url: "https://en.wikipedia.org/wiki/Mona_Lisa",
    content_type: "article",
    source_name: "Wikipedia",
    category: "art",
    prompts: ["Is the Mona Lisa genuinely great art, or just famous for being famous?", "What painting do you think deserves the Mona Lisa's level of fame?", "Does seeing art in person vs. online actually make a difference?"],
    webview_verified: true
  },
  {
    title: "Banksy and the Art of Destroying Art",
    url: "https://en.wikipedia.org/wiki/Love_is_in_the_Bin",
    content_type: "article",
    source_name: "Wikipedia",
    category: "art",
    prompts: ["Is destroying your own art a valid artistic statement?", "Did shredding the painting make it more or less valuable? What does that say about art?", "Is Banksy a genius or just really good at marketing?"],
    webview_verified: true
  },
  {
    title: "The Lost Art of Handwriting",
    url: "https://en.wikipedia.org/wiki/Penmanship",
    content_type: "article",
    source_name: "Wikipedia",
    category: "art",
    prompts: ["When's the last time you wrote something by hand? How did it feel?", "Should schools still teach cursive?", "Is there something lost when we stop writing by hand, or is it just nostalgia?"],
    webview_verified: true
  },
  {
    title: "How AI Art Is Changing Everything — And Why Artists Are Angry",
    url: "https://en.wikipedia.org/wiki/Artificial_intelligence_art",
    content_type: "article",
    source_name: "Wikipedia",
    category: "art",
    prompts: ["Is AI-generated art 'real' art? Where do you draw the line?", "Should AI be trained on artists' work without their permission?", "Will AI make human art more valuable or obsolete?"],
    webview_verified: true
  },
  {
    title: "The Story Behind Starry Night",
    url: "https://en.wikipedia.org/wiki/The_Starry_Night",
    content_type: "article",
    source_name: "Wikipedia",
    category: "art",
    prompts: ["Does knowing Van Gogh painted this from an asylum change how you see it?", "Why do we romanticize the 'tortured artist' narrative?", "What piece of art has had the biggest emotional impact on you?"],
    webview_verified: true
  },
  {
    title: "Why Modern Art Is Actually Good",
    url: "https://www.youtube.com/watch?v=v5DqmTtCPiQ",
    content_type: "video",
    source_name: "Vox",
    category: "art",
    prompts: ["Did this video change your mind about modern art at all?", "Is 'I could have done that' a valid criticism of art?", "What's a piece of modern art you genuinely don't understand?"],
    webview_verified: true
  },
  {
    title: "The Golden Ratio: Divine Proportion or Design Myth?",
    url: "https://en.wikipedia.org/wiki/Golden_ratio",
    content_type: "article",
    source_name: "Wikipedia",
    category: "art",
    prompts: ["Do you think the golden ratio is actually everywhere, or are people just looking for patterns?", "Should designers use mathematical formulas for beauty?", "What do you find beautiful that breaks all the 'rules'?"],
    webview_verified: true
  },
  {
    title: "Street Art vs. Vandalism: Where's the Line?",
    url: "https://en.wikipedia.org/wiki/Street_art",
    content_type: "article",
    source_name: "Wikipedia",
    category: "art",
    prompts: ["Is street art vandalism? Does your answer change based on how good the art is?", "Should cities create legal walls for street artists?", "What's the best street art you've seen in person?"],
    webview_verified: true
  },

  // ── BUSINESS (8) ──────────────────────────────────────────
  {
    title: "How IKEA Tricks You Into Buying More",
    url: "https://en.wikipedia.org/wiki/IKEA#Marketing_and_business_model",
    content_type: "article",
    source_name: "Wikipedia",
    category: "business",
    prompts: ["Has knowing about store layout tricks changed how you shop?", "Is IKEA's maze design manipulative or just smart business?", "What's the biggest impulse purchase you've ever made because of store design?"],
    webview_verified: true
  },
  {
    title: "The Rise and Fall of WeWork",
    url: "https://en.wikipedia.org/wiki/WeWork",
    content_type: "article",
    source_name: "Wikipedia",
    category: "business",
    prompts: ["How did so many smart investors fall for WeWork's pitch?", "Is the co-working space concept dead, or was it just executed badly?", "What current company gives you the same 'this will collapse' vibes?"],
    webview_verified: true
  },
  {
    title: "Why Costco's $1.50 Hot Dog Is a Business Masterclass",
    url: "https://en.wikipedia.org/wiki/Costco",
    content_type: "article",
    source_name: "Wikipedia",
    category: "business",
    prompts: ["Is the loss-leader strategy genius or unsustainable?", "What other companies use a similar 'anchor product' strategy?", "Would you pay more for a Costco hot dog if they raised the price?"],
    webview_verified: true
  },
  {
    title: "How Patagonia Became the Anti-Corporate Corporation",
    url: "https://en.wikipedia.org/wiki/Patagonia_(company)",
    content_type: "article",
    source_name: "Wikipedia",
    category: "business",
    prompts: ["Can a company genuinely be anti-capitalist while selling $300 jackets?", "Is Patagonia's model scalable, or is it the exception that proves the rule?", "Would you pay more for a product from a company you believe in?"],
    webview_verified: true
  },
  {
    title: "The Four-Day Work Week: Results From the World's Largest Trial",
    url: "https://en.wikipedia.org/wiki/Four-day_workweek",
    content_type: "article",
    source_name: "Wikipedia",
    category: "business",
    prompts: ["Would a 4-day week work in your industry?", "Why do you think employers resist it even when the data supports it?", "What would you do with your extra day off?"],
    webview_verified: true
  },
  {
    title: "How Netflix Almost Died (Twice)",
    url: "https://en.wikipedia.org/wiki/Netflix#History",
    content_type: "article",
    source_name: "Wikipedia",
    category: "business",
    prompts: ["What's the closest your career or a project has come to failing before succeeding?", "Is Netflix's current strategy working, or are they making the same mistakes again?", "What company today reminds you of early Netflix?"],
    webview_verified: true
  },
  {
    title: "The Economics of Fast Fashion",
    url: "https://en.wikipedia.org/wiki/Fast_fashion",
    content_type: "article",
    source_name: "Wikipedia",
    category: "business",
    prompts: ["How much of your wardrobe is fast fashion? Does this make you uncomfortable?", "Is it realistic to ask consumers to buy less when fast fashion is so cheap?", "Should there be a 'carbon label' on clothing like there is on food?"],
    webview_verified: true
  },
  {
    title: "Why Japan Has So Many Vending Machines",
    url: "https://en.wikipedia.org/wiki/Vending_machines_in_Japan",
    content_type: "article",
    source_name: "Wikipedia",
    category: "business",
    prompts: ["What product do you wish you could buy from a vending machine?", "Why hasn't the vending machine culture caught on elsewhere?", "Is the vending machine model better for some businesses than brick-and-mortar?"],
    webview_verified: true
  },

  // ── BONUS: FILL TO 100 (8 more) ──────────────────────────
  {
    title: "The Overview Effect: How Seeing Earth From Space Changes You",
    url: "https://en.wikipedia.org/wiki/Overview_effect",
    content_type: "article",
    source_name: "Wikipedia",
    category: "philosophy",
    prompts: ["Would seeing Earth from space change you?", "Is the overview effect a genuine epiphany or just adrenaline and awe?", "Should every world leader be sent to space?"],
    webview_verified: true
  },
  {
    title: "How Language Shapes the Way We Think",
    url: "https://www.youtube.com/watch?v=RKK7wGAYP6k",
    content_type: "video",
    source_name: "TED",
    category: "science",
    prompts: ["Has learning another language changed how you think?", "Are there emotions or ideas you can express in one language but not another?", "If language shapes thought, what are English speakers missing?"],
    webview_verified: true
  },
  {
    title: "The Psychology of Money: Why Smart People Make Dumb Financial Decisions",
    url: "https://en.wikipedia.org/wiki/Behavioral_economics",
    content_type: "article",
    source_name: "Wikipedia",
    category: "business",
    prompts: ["What's the dumbest financial decision you've made that felt rational at the time?", "Is financial literacy the answer, or are we just wired to be bad with money?", "Which cognitive bias costs you the most money?"],
    webview_verified: true
  },
  {
    title: "The History of Color: Blue Didn't Always Exist",
    url: "https://en.wikipedia.org/wiki/Blue#In_culture_and_religion",
    content_type: "article",
    source_name: "Wikipedia",
    category: "art",
    prompts: ["Is it possible that ancient people literally couldn't see blue?", "What color do you think future civilizations might 'discover'?", "Does naming something change how we perceive it?"],
    webview_verified: true
  },
  {
    title: "How Algorithms Decide Who Gets Hired",
    url: "https://en.wikipedia.org/wiki/Algorithmic_bias",
    content_type: "article",
    source_name: "Wikipedia",
    category: "technology",
    prompts: ["Would you rather be evaluated by an AI or a human hiring manager?", "Can algorithmic bias ever be fully eliminated?", "Is a biased algorithm better or worse than a biased human?"],
    webview_verified: true
  },
  {
    title: "The Science of Procrastination — And How to Beat It",
    url: "https://en.wikipedia.org/wiki/Procrastination",
    content_type: "article",
    source_name: "Wikipedia",
    category: "health",
    prompts: ["Be honest — are you procrastinating right now?", "Is procrastination laziness or emotional avoidance?", "What's your most effective anti-procrastination trick?"],
    webview_verified: true
  },
  {
    title: "Why We're Fascinated by Ancient Egypt",
    url: "https://en.wikipedia.org/wiki/Egyptomania",
    content_type: "article",
    source_name: "Wikipedia",
    category: "history",
    prompts: ["Why does ancient Egypt capture our imagination more than other ancient civilizations?", "Is our fascination respectful or does it border on cultural obsession?", "What ancient mystery do you most want solved?"],
    webview_verified: true
  },
  {
    title: "What Happens to Your Body During Intermittent Fasting",
    url: "https://en.wikipedia.org/wiki/Intermittent_fasting",
    content_type: "article",
    source_name: "Wikipedia",
    category: "health",
    prompts: ["Have you tried intermittent fasting? What was your experience?", "Is fasting a genuine health tool or just another diet trend?", "Is it weird that 'not eating' became a wellness brand?"],
    webview_verified: true
  },
];

// Output as JSON for Supabase REST API insertion
console.log(JSON.stringify(finds, null, 2));
console.log(`\nTotal finds: ${finds.length}`);

// Category breakdown
const cats: Record<string, number> = {};
const types: Record<string, number> = {};
for (const f of finds) {
  cats[f.category] = (cats[f.category] || 0) + 1;
  types[f.content_type] = (types[f.content_type] || 0) + 1;
}
console.log('\nBy category:', cats);
console.log('By type:', types);
