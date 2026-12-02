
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

function saveConfig(config) {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('annuler')
        .setDescription('Arrêter la cérémonie en cours'),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({
                content: '❌ Tu dois être administrateur pour utiliser cette commande.',
                ephemeral: true
            });
        }

        const config = loadConfig();

        if (!config.ceremony?.active) {
            return interaction.reply({
                content: '❌ Aucune cérémonie n’est en cours.',
                ephemeral: true
            });
        }

        config.ceremony.active = false;
        config.ceremony.votes = {};
        config.ceremony.pending = {};
        config.ceremony.startedAt = null;

        saveConfig(config);

        return interaction.reply({
            content: '🛑 La cérémonie a été annulée. Les votes en cours ont été supprimés.',
            ephemeral: true
        });
    }
};
