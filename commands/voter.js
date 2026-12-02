const {
    SlashCommandBuilder
} = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('voter')
        .setDescription('Recevoir ou reprendre son bulletin de vote'),

    async execute(interaction) {
        if (!interaction.client.startVoting) {
            return interaction.reply({
                content: '❌ Le système de vote n’est pas encore prêt.',
                ephemeral: true
            });
        }

        await interaction.deferReply({ ephemeral: true });

        try {
            await interaction.client.startVoting(interaction.user);

            return interaction.editReply(
                '📩 Ton bulletin de vote a été envoyé en message privé !'
            );
        } catch (error) {
            return interaction.editReply(
                '❌ Impossible de t’envoyer un message privé. Vérifie que tes MP sont ouverts.'
            );
        }
    }
};