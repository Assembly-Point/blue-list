/*
 * Role: the content of the demo environment (a blueberry farm: grow, cultivate, sell). Data only.
 * Dates are day offsets from today, so the demo always looks current. demo-blueberry.js writes it.
 * UI content is Québec French.
 */
(function (global) {
  'use strict';

  // Lists by name; existing ones (same name) are reused.
  var LISTS = ['Inbox', 'À faire', 'En cours', 'Bloqué', 'Terminé'];

  var LABELS = [
    { name: 'Culture', color: 'green' },
    { name: 'Récolte', color: 'blue' },
    { name: 'Vente', color: 'orange' },
    { name: 'Administration', color: 'purple' },
  ];

  // Every seeded card and document carries this mark; « Retirer les données de test » takes it out.
  var TEST_LABEL = { name: 'Données de test', color: 'red' };

  var PEOPLE = ['Marie Tremblay', 'Jacques Bouchard', 'Sophie Gagnon', 'Félix Côté'];

  var PLACES = [
    { key: 'champ', name: 'Champ Nord', kind: 'champ', notes: '2 hectares de bleuetiers en corymbe (Patriot, Bluecrop).' },
    { key: 'serre', name: 'Serre de propagation', kind: 'serre', notes: 'Boutures et jeunes plants.' },
    { key: 'entrepot', name: 'Chambre froide', kind: 'entrepôt', notes: 'Conservation à 1 °C après la cueillette.' },
    { key: 'kiosque', name: 'Kiosque à la ferme', kind: 'kiosque', notes: 'Vente directe, 9 h à 18 h en saison.' },
    { key: 'marche', name: 'Marché public', kind: 'marché', notes: 'Samedi matin, table 14.' },
  ];

  // impact and ease 0 to 10; due and start are day offsets; who = PEOPLE; place = PLACES key;
  // sub = [text, percent]; project = PROJECTS key.
  var CARDS = [
    {
      name: 'Analyser le sol du Champ Nord (pH 4,5 à 5,5)', list: 'Terminé', label: 'Culture', impact: 8, ease: 8, start: -21, due: -14, done: true,
      who: 'Jacques Bouchard', place: 'champ', project: 'plantation', desc: 'Le bleuetier veut un sol acide. Résultat du labo : pH 5,9, à corriger avec du soufre.',
      sub: [['Prélever 10 échantillons', 100], ['Envoyer au laboratoire', 100]],
    },
    {
      name: 'Épandre le soufre pour acidifier le sol', list: 'En cours', label: 'Culture', impact: 9, ease: 6, start: -3, due: 4,
      who: 'Jacques Bouchard', place: 'champ', project: 'plantation', desc: 'Environ 500 kg/ha, puis incorporer en surface.',
      sub: [['Acheter le soufre élémentaire', 100], ['Épandre le secteur ouest', 100], ['Épandre le secteur est', 0]],
    },
    {
      name: 'Installer l’irrigation goutte à goutte', list: 'À faire', label: 'Culture', impact: 9, ease: 4, start: 2, due: 14,
      who: 'Félix Côté', place: 'champ', project: 'plantation', desc: 'Les bleuetiers ont les racines en surface : 2,5 à 5 cm d’eau par semaine.',
      sub: [['Dessiner le réseau', 100], ['Commander les tuyaux', 30], ['Raccorder au puits', 0], ['Tester la pression', 0]],
    },
    {
      name: 'Pailler avec des copeaux de pin', list: 'À faire', label: 'Culture', impact: 7, ease: 7, due: 21, who: 'Félix Côté', place: 'champ', project: 'plantation',
      desc: '10 cm de paillis pour garder l’humidité et l’acidité.',
    },
    {
      name: 'Tailler les bleuetiers en dormance', list: 'Inbox', label: 'Culture', impact: 7, ease: 5, due: 75, who: 'Marie Tremblay', place: 'champ',
      desc: 'Retirer le bois mort et les tiges de plus de six ans.',
    },
    {
      name: 'Poser les filets contre les oiseaux', list: 'Bloqué', label: 'Récolte', impact: 8, ease: 5, due: 30, blocked: true, who: 'Félix Côté', place: 'champ',
      project: 'recolte', desc: 'En attente de la livraison des filets.',
    },
    {
      name: 'Commander les ruches pour la pollinisation', list: 'À faire', label: 'Culture', impact: 9, ease: 8, due: 10, who: 'Marie Tremblay', project: 'recolte',
      desc: 'Environ 5 ruches par hectare à la floraison.',
    },
    {
      name: 'Embaucher les cueilleurs de la saison', list: 'En cours', label: 'Administration', impact: 8, ease: 4, start: -7, due: 25, who: 'Sophie Gagnon', project: 'recolte',
      sub: [['Publier l’offre', 100], ['Passer les entrevues', 40], ['Préparer la formation sur l’hygiène', 0]],
    },
    {
      name: 'Entretenir la chambre froide', list: 'À faire', label: 'Récolte', impact: 8, ease: 7, due: 12, who: 'Jacques Bouchard', place: 'entrepot', project: 'recolte',
    },
    {
      name: 'Commander les contenants de 500 ml et 1 L', list: 'Inbox', label: 'Vente', impact: 6, ease: 9, due: 18, who: 'Sophie Gagnon', project: 'ventes',
    },
    {
      name: 'Négocier avec l’épicerie du village', list: 'En cours', label: 'Vente', impact: 9, ease: 5, start: -2, due: 6, who: 'Sophie Gagnon', project: 'ventes',
      desc: 'Proposer 60 casseaux par semaine pendant la saison.',
      sub: [['Préparer la liste de prix', 100], ['Faire goûter un échantillon', 50], ['Signer l’entente', 0]],
    },
    {
      name: 'Réserver la table au marché public', list: 'Terminé', label: 'Vente', impact: 7, ease: 10, due: -5, done: true, who: 'Sophie Gagnon', place: 'marche', project: 'ventes',
    },
    {
      name: 'Préparer le kiosque et l’affiche d’autocueillette', list: 'À faire', label: 'Vente', impact: 7, ease: 6, due: 28, who: 'Marie Tremblay', place: 'kiosque', project: 'ventes',
      sub: [['Repeindre le kiosque', 0], ['Imprimer l’affiche', 0], ['Installer la balance', 0]],
    },
    {
      name: 'Renouveler le permis de vente et l’assurance', list: 'À faire', label: 'Administration', impact: 10, ease: 8, due: 3, who: 'Marie Tremblay',
    },
  ];

  var OBJECTIVE = 'Vendre 8 000 kg de bleuets cette saison';
  var PROJECTS = {
    plantation: 'Préparer le champ',
    recolte: 'Récolte de l’été',
    ventes: 'Ventes et clients',
  };
  var SCHEMA = {
    components: [
      { id: 'culture', name: 'Culture', fields: [
        { key: 'variety', label: 'Variété', kind: 'text' },
        { key: 'planted', label: 'Plantation', kind: 'date' },
        { key: 'plants', label: 'Plants', kind: 'number' },
        { key: 'harvest', label: 'Récolte prévue', kind: 'text' },
      ] },
      { id: 'sale', name: 'Vente', fields: [
        { key: 'price', label: 'Prix', kind: 'number', unit: '$' },
        { key: 'format', label: 'Format', kind: 'text' },
        { key: 'contact', label: 'Personne-ressource', kind: 'text' },
      ] },
    ],
    types: [
      { id: 'variety', name: 'Variété de bleuet', icon: 'plant', nature: 'living', components: ['culture'] },
      { id: 'product', name: 'Produit', icon: 'box', nature: 'matter', components: ['sale'] },
      { id: 'customer', name: 'Client', icon: 'building-community', nature: 'social', components: ['sale'] },
      { id: 'equipment', name: 'Équipement', icon: 'tool', nature: 'matter', components: [] },
    ],
  };

  // relations are [type, target name]
  var ENTITIES = [
    { name: 'Patriot', type: 'variety', data: { culture: { variety: 'Vaccinium corymbosum', plants: 1200, harvest: 'mi-juillet' } } },
    { name: 'Bluecrop', type: 'variety', data: { culture: { variety: 'Vaccinium corymbosum', plants: 1800, harvest: 'fin juillet à mi-août' } } },
    { name: 'Northblue', type: 'variety', data: { culture: { variety: 'Demi-haut, très rustique', plants: 600, harvest: 'fin juillet' } } },
    { name: 'Casseau de bleuets frais', type: 'product', data: { sale: { price: 6, format: '500 ml' } }, relations: [['fait de', 'Bluecrop']] },
    { name: 'Confiture de bleuets', type: 'product', data: { sale: { price: 8.5, format: '250 ml' } }, relations: [['fait de', 'Northblue']] },
    { name: 'Autocueillette', type: 'product', data: { sale: { price: 7, format: 'le kilo' } } },
    { name: 'Épicerie du village', type: 'customer', data: { sale: { contact: 'M. Lavoie', format: '60 casseaux par semaine' } }, relations: [['achète', 'Casseau de bleuets frais']] },
    { name: 'Boulangerie La Mie', type: 'customer', data: { sale: { contact: 'Julie Roy', format: '10 kg par semaine' } }, relations: [['achète', 'Casseau de bleuets frais']] },
    { name: 'Système d’irrigation', type: 'equipment' },
    { name: 'Chambre froide', type: 'equipment' },
  ];

  var DOCS = [
    {
      title: 'Guide de culture du bleuet',
      tags: 'culture',
      body: '# Guide de culture du bleuet\n\n## Sol\n- pH entre 4,5 et 5,5\n- Bien drainé, riche en matière organique\n\n## Eau\n- 2,5 à 5 cm par semaine, au goutte à goutte\n\n## Taille\n- En dormance, en mars\n- Garder 6 à 8 tiges vigoureuses par plant\n\n## Pollinisation\n- Au moins deux variétés et des ruches à la floraison',
    },
    {
      title: 'Calendrier de la saison',
      tags: 'culture|récolte',
      body: '# Calendrier de la saison\n\n| Mois | Travaux |\n| --- | --- |\n| Mars | Taille |\n| Mai | Ruches, fertilisation |\n| Juin | Filets, irrigation |\n| Juillet et août | Récolte et vente |\n| Octobre | Paillis et analyse de sol |',
    },
    {
      title: 'Plan de vente',
      tags: 'vente',
      body: '# Plan de vente\n\n## Canaux\n- Kiosque à la ferme et autocueillette\n- Marché public du samedi\n- Épicerie et boulangerie du village\n\n## Prix\n- Casseau 500 ml : 6 $\n- Autocueillette : 7 $ le kilo\n- Confiture 250 ml : 8,50 $',
    },
    {
      title: 'Procédure de cueillette',
      tags: 'récolte',
      body: '# Procédure de cueillette\n\n1. Se laver les mains\n2. Cueillir seulement les fruits entièrement bleus\n3. Remplir les contenants sans écraser\n4. Mettre à la chambre froide en moins de 2 heures',
    },
  ];

  global.DemoBlueberryData = {
    LISTS: LISTS,
    LABELS: LABELS,
    TEST_LABEL: TEST_LABEL,
    PEOPLE: PEOPLE,
    PLACES: PLACES,
    CARDS: CARDS,
    OBJECTIVE: OBJECTIVE,
    PROJECTS: PROJECTS,
    SCHEMA: SCHEMA,
    ENTITIES: ENTITIES,
    DOCS: DOCS,
  };
})(typeof window !== 'undefined' ? window : this);
