
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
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
        .setName('categorie')
        .setDescription('Gérer les catégories du Ballon d’Or')
        .addSubcommand(sub =>
            sub.setName('creer')
                .setDescription('Créer une catégorie')
                .addStringOption(option =>
                    option.setName('nom')
                        .setDescription('Nom de la catégorie')
                        .setRequired(true))
                .addIntegerOption(option =>
                    option.setName('places')
                        .setDescription('Nombre de places dans le classement')
                        .setMinValue(1)
                        .setMaxValue(20)
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('points')
                        .setDescription('Points par place, séparés par des virgules')
                        .setRequired(true))
        )
        .addSubcommand(sub =>
            sub.setName('supprimer')
                .setDescription('Supprimer une catégorie')
                .addStringOption(option =>
                    option.setName('nom')
                        .setDescription('Nom de la catégorie')
                        .setRequired(true))
        ),

    async execute(interaction) {
        console.log('Permissions reçues :', interaction.memberPermissions?.toArray());
        if (!interaction.memberPermissions?.has('Administrator')) {
            return interaction.reply({
                content: '❌ Tu dois être administrateur pour utiliser cette commande.',
                ephemeral: true
            });
        }

        const config = loadConfig();
        const action = interaction.options.getSubcommand();
        const nom = interaction.options.getString('nom').trim();

        if (action === 'creer') {
            const places = interaction.options.getInteger('places');
            const points = interaction.options.getString('points')
                .split(',')
                .map(p => Number(p.trim()));

            if (config.categories.some(c => c.nom.toLowerCase() === nom.toLowerCase())) {
                return interaction.reply({
                    content: '❌ Cette catégorie existe déjà.',
                    ephemeral: true
                });
            }

            if (
                points.length !== places ||
                points.some(p => !Number.isInteger(p) || p < 0)
            ) {
                return interaction.reply({
                    content: `❌ Il faut exactement ${places} valeurs entières positives ou nulles.`,
                    ephemeral: true
                });
            }

            config.categories.push({
                nom,
                places,
                points,
                candidats: []
            });

            saveConfig(config);

            return interaction.reply({
                content: `🏆 Catégorie **${nom}** créée !\nPlaces : ${places}\nPoints : ${points.join(' / ')}`,
                ephemeral: true
            });
        }

        if (action === 'supprimer') {
            const index = config.categories.findIndex(
                c => c.nom.toLowerCase() === nom.toLowerCase()
            );

            if (index === -1) {
                return interaction.reply({
                    content: '❌ Catégorie introuvable.',
                    ephemeral: true
                });
            }

            if (config.ceremony?.active) {
                return interaction.reply({
                    content: '❌ Impossible de supprimer une catégorie pendant la cérémonie.',
                    ephemeral: true
                });
            }

            config.categories.splice(index, 1);
            saveConfig(config);

            return interaction.reply({
                content: `🗑️ Catégorie **${nom}** supprimée.`,
                ephemeral: true
            });
        }
    }
};
