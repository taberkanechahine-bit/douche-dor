
const {
    SlashCommandBuilder,
    PermissionFlagsBits
} = require('discord.js');

const fs = require('fs');
const path = require('path');

const configPath = path.join(__dirname, '..', 'config.json');

function loadConfig() {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('votes')
        .setDescription('Consulter les bulletins de vote')
        .addStringOption(option =>
            option.setName('categorie')
                .setDescription('Catégorie à consulter')
                .setRequired(true)
        ),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({
                content: '❌ Tu dois être administrateur pour utiliser cette commande.',
                ephemeral: true
            });
        }

        const config = loadConfig();
        const nom = interaction.options.getString('categorie');

        const categorie = config.categories.find(
            c => c.nom.toLowerCase() === nom.toLowerCase()
        );

        if (!categorie) {
            return interaction.reply({
                content: '❌ Catégorie introuvable.',
                ephemeral: true
            });
        }

        const bulletins = config.ceremony?.votes?.[categorie.nom] || {};
        const entrees = Object.entries(bulletins);

        if (!entrees.length) {
            return interaction.reply({
                content: `Aucun bulletin enregistré pour **${categorie.nom}**.`,
                ephemeral: true
            });
        }

        const lignes = entrees.map(([votant, classement], index) => {
            const choix = classement.map((id, place) =>
                `${place + 1}. <@${id}>`
            ).join('\n');

            return `**Bulletin ${index + 1}** — <@${votant}>\n${choix}`;
        });

        const pages = [];
        for (let i = 0; i < lignes.length; i += 5) {
            pages.push(lignes.slice(i, i + 5).join('\n\n'));
        }

        return interaction.reply({
            content: `📋 **Bulletins : ${categorie.nom}**\n\n${pages[0]}`,
            ephemeral: true
        });
    }
};
