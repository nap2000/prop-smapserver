#!/bin/sh

export BUILD_ID=${BUILD_ID:-$(git rev-parse --short HEAD 2>/dev/null || date +%Y%m%d%H%M%S)}

#
# Webforms, compiled first; smapServer's dep.sh adds the bundle to its deployment
#
cd webform
./dep.sh $1
cd ..

#
# Editor and miscelaneous
#
cd smapServer
./dep.sh $1
cd ..

#
# Analysis Module
#
cd fieldAnalysis
./dep.sh $1
cd ..

#
# Tasks Module
#
cd tasks
./dep.sh $1
cd ..

#
# Admin Module
#
cd fieldManagerClient
./dep.sh $1
cd ..

#
# Webforms Manager
#
cd myWork
./dep.sh $1
cd ..
