// every powerup and its 4 choices. plain data, so the server imports it too: it picks each day's
// options (one choice of each powerup) and checks results against them
export const POWERUPS = {
    stick: {
        x: 30,
        choices: {
            1: {
                id: "slang",
                title: "Stir the Pot",
                description: "Allow slang terms to count for your run"
            },
            2: {
                id: "phonetic",
                title: "Stik tu et",
                description: "Allow phonetic spellings of words"
            },
            3: {
                id: "doubleDip",
                title: "Double Dip",
                description: "Allow two words combined score for one round"
            },
            4: {
                id: "combOver",
                title: "Comb Over",
                description: "Allow words one letter away from a real word"
            }
        },
        
    },
    flower: {
        x: 90,
        choices: {
            1: {
                id: "fullBloom",
                title: "Full Bloom",
                description: "Change one of your honeycomb letters permanently"
            },
            2: {
                id: "pollinate",
                title: "Pollinate",
                description: "Duplicate three letters for one round"
            },
            3: {
                id: "nectar",
                title: "Nectar of the Gods",
                description: "Draw an additional starting tile"
            },
            4: {
                id: "drunkNectar",
                title: "Drunk on Nectar",
                description: "Draw two additional starting tiles, but have only 15 seconds per round"
            }
        }
    },
    jar: {
        x: 152,
        choices: {
            1: {
                id: "potOfGold",
                title: "Pot of Gold",
                description: "The banned letter rule doesn't apply for your run"
            },
            2: {    
                id: "goldenElixir",
                title: "Golden Elixir",
                description: "The required letter rule doesn't apply for your run"
            },
            3: {
                id: "police",
                title: "Honey Pot Police",
                description: "Choose a letter that you didn't play, to be banned tomorrow",
                disclaimer: "This powerup only activates once per day"
            },
            4: {
                id: "honeymoon",
                title: "Honeymoon",
                description: "Choose a letter that you played, to be required tomorrow",
                disclaimer: "This powerup only activates once per day"
            }
        }
    },
}

// the jar choice that lifts the day's rule: Pot of Gold on a banned letter day, Golden Elixir on a
// required one. the jar falls back to it once tomorrow's rule is claimed (Honey Pot Police and
// Honeymoon are only offered while it isn't)
export const RULE_JAR = { banned: "potOfGold", required: "goldenElixir" };
export const CLAIM_JARS = ["police", "honeymoon"];
