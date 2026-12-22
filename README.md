# Smap Client

This repository contains the client code (Web Browser) included in a release of the smap server.

## Modules

The client code is grouped into modules
* fieldManagerClient, administration Pages
* tasks, anything related to tasks
* fieldAnalysis,  the internal dashboard
* myWork,  launch and manage webForms
* webform, the form engine used by webForms, a fork of Enketo Core (Apache 2.0 licence, see webform/LICENSE).  It was a
  separate repository until January 2027; its history is kept here.  Its bundle is built first and copied into smapServer
* smapServer, everything else


## Development

* Clone this project into ~/git
* Set an environment variable WEBSITE_DOCS equal the document root for the Apache web server
* Create a directory called "deploy" in your hone directory (~/deploy)
* Install Node and npm; dep.sh runs `npm run build` (webpack) in each module

## Deployment

Run the script depAll.sh to build and deploy the modules, including webform.
