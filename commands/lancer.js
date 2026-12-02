
const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const fs = require('fs');
const path = require('path');

const configPath = path.join(__dirname, '..', 'config.json');

function loadConfig() {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('lancer')
        .setDescription('Préparer le lancement de la cérémonie'),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({
                content: '❌ Tu dois être administrateur pour utiliser cette commande.',
                ephemeral: true
            });
        }

        const config = loadConfig();

        if (config.ceremony?.active) {
            return interaction.reply({
                content: '❌ Une cérémonie est déjà en cours.',
                ephemeral: true
            });
        }

        if (!config.categories.length) {
            return interaction.reply({
                content: '❌ Crée d’abord au moins une catégorie.',
                ephemeral: true
            });
        }

        const erreurs = config.categories.filter(c =>
            !c.candidats || c.candidats.length <= c.places
        );

        if (erreurs.length) {
            return interaction.reply({
                content: '❌ Il manque des candidats dans : ' +
                    erreurs.map(c => `**${c.nom}**`).join(', '),
                ephemeral: true
            });
        }

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('ceremony_confirm')
                .setLabel('Confirmer le lancement')
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId('ceremony_cancel')
                .setLabel('Annuler')
                .setStyle(ButtonStyle.Danger)
        );

        return interaction.reply({
            content: '🏆 **Confirmation de la cérémonie DOUCHE D’OR**\n\n' +
                `Catégories : ${config.categories.length}\n` +
                'Les membres recevront un message privé pour voter.\n\n' +
                '**Confirmer le lancement ?**',
            components: [row],
            ephemeral: true
        });
    }
};
