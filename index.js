
require('dotenv').config();

const {
    Client,
    GatewayIntentBits,
    Collection,
    REST,
    Routes,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder
} = require('discord.js');

const fs = require('fs');
const path = require('path');

if (!process.env.TOKEN || !process.env.CLIENT_ID || !process.env.GUILD_ID) {
    throw new Error('Il manque TOKEN, CLIENT_ID ou GUILD_ID dans .env');
}

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers
    ]
});

client.commands = new Collection();

const commandsPath = path.join(__dirname, 'commands');

for (const file of fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'))) {
    const command = require(path.join(commandsPath, file));

    if (!command.data || !command.execute) {
        throw new Error(`Commande invalide : ${file}`);
    }

    client.commands.set(command.data.name, command);
}

const configPath = path.join(__dirname, 'config.json');

function loadConfig() {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

function saveConfig(config) {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
}

function getSelections(config, category, voterId) {
    config.ceremony.pending ??= {};
    config.ceremony.pending[category.nom] ??= {};

    if (!config.ceremony.pending[category.nom][voterId]) {
        config.ceremony.pending[category.nom][voterId] =
            Array(category.places).fill(null);
    }

    return config.ceremony.pending[category.nom][voterId];
}

function createBallot(config, categoryIndex, voterId, page) {
    const category = config.categories[categoryIndex];
    const selections = getSelections(config, category, voterId);

    const totalPages = Math.ceil(category.places / 4);
    const start = page * 4;
    const end = Math.min(start + 4, category.places);

    const rows = [];

    for (let slot = start; slot < end; slot++) {
        const usedByOthers = selections.filter(
            (id, index) => id && index !== slot
        );

        const available = category.candidats.filter(candidate =>
            candidate.id !== voterId &&
            !usedByOthers.includes(candidate.id)
        );

        if (!available.length) continue;

        const menu = new StringSelectMenuBuilder()
            .setCustomId(`select|${categoryIndex}|${voterId}|${slot}`)
            .setPlaceholder(
                selections[slot]
                    ? `Place ${slot + 1} : modifier le candidat`
                    : `Choisir la ${slot + 1}e place`
            )
            .setMinValues(1)
            .setMaxValues(1)
            .addOptions(
                available.map(candidate => ({
                    label: candidate.nom.slice(0, 100),
                    value: candidate.id,
                    default: selections[slot] === candidate.id
                }))
            );

        rows.push(new ActionRowBuilder().addComponents(menu));
    }

    const complete = selections.every(Boolean) &&
        new Set(selections).size === category.places;

    rows.push(
        new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`page|${categoryIndex}|${voterId}|${page - 1}`)
                .setLabel('Précédent')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(page === 0),

            new ButtonBuilder()
                .setCustomId(`page|${categoryIndex}|${voterId}|${page + 1}`)
                .setLabel('Suivant')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(page >= totalPages - 1),

            new ButtonBuilder()
                .setCustomId(`submit|${categoryIndex}|${voterId}`)
                .setLabel('Valider mon vote')
                .setStyle(ButtonStyle.Success)
                .setDisabled(!complete)
        )
    );

    const recap = selections.map((id, index) => {
        if (!id) return `${index + 1}. Non choisi`;
        const candidate = category.candidats.find(c => c.id === id);
        return `${index + 1}. ${candidate ? candidate.nom : 'Inconnu'}`;
    }).join('\n');

    return {
        content:
            `🏆 **DOUCHE D'OR — ${category.nom}**\n` +
            `Page ${page + 1}/${totalPages}\n\n` +
            `**Ton classement :**\n${recap}\n\n` +
            'Choisis un candidat pour chaque place, puis valide ton bulletin.',
        components: rows
    };
}

client.startVoting = async function (user) {
    const config = loadConfig();

    if (!config.ceremony.active) {
        throw new Error('Aucune cérémonie active.');
    }

    const categoryIndex = config.categories.findIndex(category =>
        !config.ceremony.votes?.[category.nom]?.[user.id]
    );

    if (categoryIndex === -1) {
        throw new Error('Tous les votes sont déjà terminés.');
    }

    const category = config.categories[categoryIndex];

    const available = category.candidats.filter(c => c.id !== user.id);

    if (available.length < category.places) {
        throw new Error('Pas assez de candidats disponibles pour ce votant.');
    }

    const page = 0;
    const ballot = createBallot(config, categoryIndex, user.id, page);

    saveConfig(config);

    return user.send(ballot);
};

client.once('ready', () => {
    console.log(`🏆 DOUCHE D'OR connecté : ${client.user.tag}`);
});

client.on('interactionCreate', async interaction => {
    try {
        // COMMANDES SLASH
        if (interaction.isChatInputCommand()) {
            const command = client.commands.get(interaction.commandName);
            if (command) await command.execute(interaction);
            return;
        }

        // MENUS DE SÉLECTION
        if (interaction.isStringSelectMenu()) {
            const parts = interaction.customId.split('|');

            if (parts[0] !== 'select') return;

            const categoryIndex = Number(parts[1]);
            const voterId = parts[2];
            const slot = Number(parts[3]);

            if (interaction.user.id !== voterId) {
                return interaction.reply({
                    content: '❌ Ce bulletin ne t’appartient pas.',
                    ephemeral: true
                });
            }

            const config = loadConfig();
            const category = config.categories[categoryIndex];

            if (!config.ceremony.active || !category) {
                return interaction.reply({
                    content: '❌ Cette cérémonie n’est plus disponible.',
                    ephemeral: true
                });
            }

            const selections = getSelections(config, category, voterId);
            const candidateId = interaction.values[0];

            if (candidateId === voterId) {
                return interaction.reply({
                    content: '❌ Tu ne peux pas voter pour toi-même.',
                    ephemeral: true
                });
            }

            if (selections.some((id, index) =>
                id === candidateId && index !== slot
            )) {
                return interaction.reply({
                    content: '❌ Tu as déjà choisi ce candidat à une autre place.',
                    ephemeral: true
                });
            }

            selections[slot] = candidateId;
            saveConfig(config);

            const page = Math.floor(slot / 4);

            return interaction.update(
                createBallot(config, categoryIndex, voterId, page)
            );
        }

        // BOUTONS
        if (interaction.isButton()) {
            const parts = interaction.customId.split('|');
            const action = parts[0];

            // ANNULER LA CONFIRMATION
            if (interaction.customId === 'ceremony_cancel') {
                return interaction.update({
                    content: '❌ Lancement de la cérémonie annulé.',
                    components: []
                });
            }

            // CONFIRMER LA CÉRÉMONIE
            if (interaction.customId === 'ceremony_confirm') {
                const config = loadConfig();

                if (config.ceremony.active) {
                    return interaction.update({
                        content: '❌ Une cérémonie est déjà en cours.',
                        components: []
                    });
                }

                const invalid = config.categories.filter(category =>
                    !category.candidats ||
                    category.candidats.length < category.places
                );

                if (!config.categories.length || invalid.length) {
                    return interaction.update({
                        content: '❌ Vérifie les catégories et les candidats avant de lancer.',
                        components: []
                    });
                }

                config.ceremony.active = true;
                config.ceremony.votes = {};
                config.ceremony.pending = {};
                config.ceremony.startedAt = Date.now();

                for (const category of config.categories) {
                    config.ceremony.votes[category.nom] = {};
                    config.ceremony.pending[category.nom] = {};
                }

                saveConfig(config);

                await interaction.update({
                    content: '🏆 **La cérémonie DOUCHE D’OR est lancée !** Les membres vont recevoir leurs bulletins en message privé.',
                    components: []
                });

                const members = await interaction.guild.members.fetch();

                let sent = 0;
                let failed = 0;

                for (const member of members.values()) {
                    if (member.user.bot) continue;

                    try {
                        await client.startVoting(member.user);
                        sent++;
                    } catch (error) {
                        failed++;
                        console.log(`MP non envoyé à ${member.user.tag} : ${error.message}`);
                    }
                }

                console.log(`Votes envoyés : ${sent} | Échecs : ${failed}`);
                return;
            }

            // VÉRIFICATION DES AUTRES BOUTONS
            if (action === 'page' || action === 'submit') {
                const categoryIndex = Number(parts[1]);
                const voterId = parts[2];

                if (interaction.user.id !== voterId) {
                    return interaction.reply({
                        content: '❌ Ce bulletin ne t’appartient pas.',
                        ephemeral: true
                    });
                }

                const config = loadConfig();
                const category = config.categories[categoryIndex];

                if (!config.ceremony.active || !category) {
                    return interaction.reply({
                        content: '❌ Cette cérémonie n’est plus disponible.',
                        ephemeral: true
                    });
                }

                const selections = getSelections(config, category, voterId);

                // CHANGEMENT DE PAGE
                if (action === 'page') {
                    const page = Number(parts[3]);
                    const totalPages = Math.ceil(category.places / 4);

                    if (page < 0 || page >= totalPages) {
                        return interaction.reply({
                            content: '❌ Page invalide.',
                            ephemeral: true
                        });
                    }

                    return interaction.update(
                        createBallot(config, categoryIndex, voterId, page)
                    );
                }

                // VALIDATION DU BULLETIN
                if (action === 'submit') {
                    if (
                        selections.length !== category.places ||
                        selections.some(id => !id) ||
                        new Set(selections).size !== category.places
                    ) {
                        return interaction.reply({
                            content: '❌ Termine ton classement avant de valider.',
                            ephemeral: true
                        });
                    }

                    if (selections.some(id =>
                        id === voterId ||
                        !category.candidats.some(c => c.id === id)
                    )) {
                        return interaction.reply({
                            content: '❌ Ton classement contient un candidat invalide.',
                            ephemeral: true
                        });
                    }

                    config.ceremony.votes[category.nom] ??= {};

                    if (config.ceremony.votes[category.nom][voterId]) {
                        return interaction.reply({
                            content: '❌ Tu as déjà voté pour cette catégorie.',
                            ephemeral: true
                        });
                    }

                    config.ceremony.votes[category.nom][voterId] = [...selections];

                    delete config.ceremony.pending[category.nom][voterId];

                    saveConfig(config);

                    await interaction.update({
                        content: `✅ Ton vote pour **${category.nom}** a été enregistré !`,
                        components: []
                    });

                    try {
                        await client.startVoting(interaction.user);
                    } catch (error) {
                        if (error.message === 'Tous les votes sont déjà terminés.') {
                            await interaction.followUp({
                                content: '🏆 Tous tes bulletins sont enregistrés. Merci pour ta participation !',
                                ephemeral: true
                            });
                        } else {
                            console.log(`Vote suivant impossible : ${error.message}`);
                        }
                    }

                    return;
                }
            }
        }
    } catch (error) {
        console.error(error);

        const response = {
            content: '❌ Une erreur est survenue. Vérifie la console du bot.',
            ephemeral: true
        };

        if (interaction.deferred || interaction.replied) {
            await interaction.followUp(response).catch(() => {});
        } else {
            await interaction.reply(response).catch(() => {});
        }
    }
});

async function registerCommands() {
    const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

    await rest.put(
        Routes.applicationGuildCommands(
            process.env.CLIENT_ID,
            process.env.GUILD_ID
        ),
        {
            body: [...client.commands.values()].map(command =>
                command.data.toJSON()
            )
        }
    );

    console.log(`${client.commands.size} commandes enregistrées !`);
}

(async () => {
    await registerCommands();
    await client.login(process.env.TOKEN);
})();
