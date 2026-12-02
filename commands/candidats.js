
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
        .setName('candidats')
        .setDescription('Gérer les candidats d’une catégorie')
        .addStringOption(option =>
            option.setName('categorie')
                .setDescription('Nom de la catégorie')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('identifiants')
                .setDescription('Identifiants Discord séparés par des virgules')
                .setRequired(true)),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({
                content: '❌ Tu dois être administrateur pour utiliser cette commande.',
                ephemeral: true
            });
        }

        const nom = interaction.options.getString('categorie').trim();

        const identifiants = interaction.options.getString('identifiants')
            .split(',')
            .map(id => id.trim().replace(/[<@!>]/g, ''))
            .filter(Boolean);

        const config = loadConfig();

        const categorie = config.categories.find(
            c => c.nom.toLowerCase() === nom.toLowerCase()
        );

        if (!categorie) {
            return interaction.reply({
                content: '❌ Catégorie introuvable.',
                ephemeral: true
            });
        }

        if (config.ceremony?.active) {
            return interaction.reply({
                content: '❌ Impossible de modifier les candidats pendant la cérémonie.',
                ephemeral: true
            });
        }

        const uniques = [...new Set(identifiants)];

        if (uniques.length !== identifiants.length) {
            return interaction.reply({
                content: '❌ Tu as indiqué un même candidat plusieurs fois.',
                ephemeral: true
            });
        }

        if (uniques.length < categorie.places + 1) {
            return interaction.reply({
                content: `❌ Il faut au moins ${categorie.places + 1} candidats.`,
                ephemeral: true
            });
        }

        if (uniques.length > 25) {
            return interaction.reply({
                content: '❌ Maximum 25 candidats.',
                ephemeral: true
            });
        }

        await interaction.deferReply({ ephemeral: true });

        const membresValides = [];

        for (const id of uniques) {
            try {
                const membre = await interaction.guild.members.fetch(id);

                membresValides.push({
                    id: membre.id,
                    nom: membre.user.username
                });
            } catch {
                return interaction.editReply(`❌ Membre introuvable : ${id}`);
            }
        }

        categorie.candidats = membresValides;
        saveConfig(config);

        return interaction.editReply(
            `🏆 Candidats enregistrés pour **${categorie.nom}** :\n\n` +
            membresValides.map((c, i) => `${i + 1}. <@${c.id}>`).join('\n')
        );
    }
};
