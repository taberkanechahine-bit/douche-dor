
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
        .setName('resultats')
        .setDescription('Afficher le classement des votes')
        .addStringOption(option =>
            option.setName('categorie')
                .setDescription('Catégorie à afficher')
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

        const votes = config.ceremony?.votes?.[categorie.nom] || {};
        const classement = {};

        for (const candidat of categorie.candidats) {
            classement[candidat.id] = {
                nom: candidat.nom,
                points: 0,
                votes: 0
            };
        }

        for (const bulletin of Object.values(votes)) {
            bulletin.forEach((id, index) => {
                if (classement[id]) {
                    classement[id].points += categorie.points[index] || 0;
                    classement[id].votes++;
                }
            });
        }

        const resultat = Object.entries(classement)
            .sort((a, b) => b[1].points - a[1].points)
            .map(([id, c], index) =>
                `**${index + 1}.** <@${id}> — ${c.points} points (${c.votes} vote(s))`
            );

        return interaction.reply({
            content: `🏆 **Résultats : ${categorie.nom}**\n\n` +
                (resultat.length ? resultat.join('\n') : 'Aucun vote enregistré.'),
            ephemeral: true
        });
    }
};
