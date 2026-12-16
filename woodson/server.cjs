"use strict";
module.exports = {
	port: 8000,
	bindaddress: "0.0.0.0",
	backdoor: false,
	consoleips: [],
	repl: false,
	watchconfig: false,
	proxyip: ["172.16.0.0/12", "192.168.0.0/16", "10.0.0.0/8"],
	loginserver: "https://play.pokemonshowdown.com/",
	noNetRequests: true,
	subprocesses: {
		network: 1,
		simulator: 1,
		validator: 1,
		verifier: 1,
		datasearch: 1,
		battlesearch: 1,
		friends: 0,
		localartemis: 0,
		remoteartemis: 0,
	},
	routes: {
		replays: "wsmashers.liambsullivan.com/replays",
	},
};
